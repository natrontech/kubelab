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

// uploads answers what one archive asks of S3: a multipart upload, the copy
// and the deletes. It keeps nothing.
func uploads(w http.ResponseWriter, r *http.Request) {
	switch q := r.URL.Query(); {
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
// slow stream that keeps coming passes, however long it takes.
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
	defer func(w time.Duration, f int) { archiveWindow, archiveFloor = w, f }(archiveWindow, archiveFloor)
	archiveWindow, archiveFloor = time.Second, 200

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
	// The agent's script: 100 bytes every 50 ms. Stalled, it stops after the first
	// 100 and keeps the stream open. Otherwise it sends 3000 bytes in 1.5 s, longer
	// than the window, and exits 0.
	var stalled atomic.Bool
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
				for range 30 {
					if sc.Write(ctx, websocket.MessageBinary, make([]byte, 100)) != nil || stalled.Load() {
						break
					}
					time.Sleep(50 * time.Millisecond)
				}
				if !stalled.Load() {
					wsjson.Write(ctx, sc, proto.Ctrl{Type: "exit"})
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
	// The real timeout: the gateway's own deadline would come after 360 s.
	archive := func() (int, string) {
		req, _ := http.NewRequest("POST", ts.URL+"/internal/archive", strings.NewReader(`{"vm_id":"`+vm+`","key":"state/archive-test.tar.gz","script":"tar","timeout":300}`))
		req.Header.Set("Authorization", "Bearer secret")
		res, err := (&http.Client{Timeout: 20 * time.Second}).Do(req)
		if err != nil {
			t.Fatalf("archive: %v", err)
		}
		defer res.Body.Close()
		b, _ := io.ReadAll(res.Body)
		return res.StatusCode, strings.TrimSpace(string(b))
	}

	stalled.Store(true)
	if code, body := archive(); code != http.StatusGatewayTimeout || body != errStalled.Error() {
		t.Fatalf("stalled stream: %d %s; want 504 %s", code, body, errStalled)
	}
	if n := len(s.archives); n != 0 {
		t.Fatalf("%d archive slots still taken after the cut", n)
	}
	stalled.Store(false)
	if code, body := archive(); code != http.StatusOK || !strings.Contains(body, `"bytes":3000`) {
		t.Fatalf("slow steady stream: %d %s; want 200 and 3000 bytes", code, body)
	}
}
