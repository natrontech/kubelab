package gateway

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
	"github.com/natrontech/kubelab/services/lab/internal/token"
)

// storageDown makes uploads refuse a new upload.
var storageDown atomic.Bool

// uploads answers what one archive asks of S3: a multipart upload, the copy
// and the deletes. It keeps nothing.
func uploads(w http.ResponseWriter, r *http.Request) {
	switch q := r.URL.Query(); {
	case r.Method == http.MethodPost && q.Has("uploads") && storageDown.Load():
		w.WriteHeader(http.StatusForbidden)
		fmt.Fprint(w, `<Error><Code>AccessDenied</Code><Message>storage down</Message></Error>`)
	case r.Method == http.MethodPost && q.Has("uploads"):
		fmt.Fprint(w, `<InitiateMultipartUploadResult><UploadId>u</UploadId></InitiateMultipartUploadResult>`)
	case r.Method == http.MethodPost:
		fmt.Fprint(w, `<CompleteMultipartUploadResult><Bucket>saved-labs</Bucket><ETag>e</ETag></CompleteMultipartUploadResult>`)
	case r.Method == http.MethodPut && r.Header.Get("X-Amz-Copy-Source") != "":
		fmt.Fprint(w, `<CopyObjectResult><ETag>e</ETag></CopyObjectResult>`)
	case r.Method == http.MethodPut:
		io.Copy(io.Discard, r.Body)
		w.Header().Set("ETag", "e")
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}

// TestArchiveCutsAStalledStream: the learner is root in the VM and can make the
// archive stream never end. The gateway cuts it and its slot is free again. A
// stream that starts late and keeps coming slowly passes. Only the stream makes
// an archive final (504): a failure of object storage stays a 502.
func TestArchiveCutsAStalledStream(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set")
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	key := token.Random(32)
	var vm string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, agent_key_hash, paid_until)
		VALUES ('docker', 'test', 'ready', 'x', $1, now() + interval '1 hour') RETURNING id::text`, token.Hash(key)).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id::text = $1`, vm)
	store := httptest.NewServer(http.HandlerFunc(uploads))
	defer store.Close()
	s3, err := minio.New(strings.TrimPrefix(store.URL, "http://"), &minio.Options{Creds: credentials.NewStaticV4("x", "x", ""), Region: "us-east-1"})
	if err != nil {
		t.Fatal(err)
	}
	defer func(a, w time.Duration, f int) { archiveFirst, archiveWindow, archiveFloor = a, w, f }(archiveFirst, archiveWindow, archiveFloor)
	archiveFirst, archiveWindow, archiveFloor = 3*time.Second, time.Second, 200

	s := New(Config{DB: db, S3: s3, Bucket: "saved-labs", InternalToken: "secret"})
	ts := httptest.NewServer(s.Handler())
	defer ts.Close()
	hdr := http.Header{"Authorization": {"Bearer " + key}, "X-Kubelab-Vm": {vm}}
	ws := "ws" + strings.TrimPrefix(ts.URL, "http")
	c, _, err := websocket.Dial(ctx, ws+"/agent/connect", &websocket.DialOptions{HTTPHeader: hdr})
	if err != nil {
		t.Fatal(err)
	}
	defer c.CloseNow()
	// The agent runs what the request names as its script:
	//   stall   100 bytes at once, then nothing, with the stream left open
	//   late N  nothing for 1.5 s (longer than the window), then 3000 bytes in
	//           1.5 s (longer than the window again), then exit N
	//   fail    100 bytes, then exit 1
	go func() {
		for {
			var m proto.Open
			if err := wsjson.Read(ctx, c, &m); err != nil {
				return
			}
			if m.Op != "open" {
				continue
			}
			go func() {
				sc, _, err := websocket.Dial(ctx, ws+"/agent/stream?id="+m.ID, &websocket.DialOptions{HTTPHeader: hdr})
				if err != nil {
					return
				}
				defer sc.CloseNow()
				send := func() bool { return sc.Write(ctx, websocket.MessageBinary, make([]byte, 100)) == nil }
				switch m.Script {
				case "stall":
					send()
				case "fail":
					send()
					wsjson.Write(ctx, sc, proto.Ctrl{Type: "exit", Code: 1})
				default:
					time.Sleep(1500 * time.Millisecond)
					for range 30 {
						if !send() {
							break
						}
						time.Sleep(50 * time.Millisecond)
					}
					wsjson.Write(ctx, sc, proto.Ctrl{Type: "exit", Code: int(m.Script[len(m.Script)-1] - '0')})
				}
				sc.Read(ctx) // until the gateway closes the stream
			}()
		}
	}()
	for {
		s.mu.Lock()
		n := len(s.agents)
		s.mu.Unlock()
		if n > 0 {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	archive := func(script string, timeout int) (int, string) {
		req, _ := http.NewRequest("POST", ts.URL+"/internal/archive", strings.NewReader(
			fmt.Sprintf(`{"vm_id":%q,"key":"state/archive-test.tar.gz","script":%q,"timeout":%d}`, vm, script, timeout)))
		req.Header.Set("Authorization", "Bearer secret")
		res, err := (&http.Client{Timeout: 20 * time.Second}).Do(req)
		if err != nil {
			t.Fatalf("archive: %v", err)
		}
		defer res.Body.Close()
		b, _ := io.ReadAll(res.Body)
		return res.StatusCode, strings.TrimSpace(string(b))
	}
	// 300 is the real timeout: the gateway's own deadline would come after 360 s.
	for _, c := range []struct {
		name, script string
		timeout      int
		storageDown  bool
		code         int
		body         string
	}{
		{"a stream that stops is cut", "stall", 300, false, http.StatusGatewayTimeout, errStalled.Error()},
		{"a late and slow stream passes", "late 0", 300, false, http.StatusOK, `"bytes":3000`},
		{"a script that fails early may run again", "fail", 300, false, http.StatusBadGateway, "exited 1"},
		{"a script that fails after its whole timeout is final", "late 1", 1, false, http.StatusGatewayTimeout, "exited 1"},
		{"object storage that fails is not the stream's fault", "late 0", 1, true, http.StatusBadGateway, "storage down"},
	} {
		storageDown.Store(c.storageDown)
		if code, body := archive(c.script, c.timeout); code != c.code || !strings.Contains(body, c.body) {
			t.Errorf("%s: %d %s; want %d %s", c.name, code, body, c.code, c.body)
		}
		if n := len(s.archives); n != 0 {
			t.Fatalf("%s: %d archive slots still taken", c.name, n)
		}
	}
}
