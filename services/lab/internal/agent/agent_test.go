package agent

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
)

// A script that outlives its timeout, still printing, ends with an exit frame
// (code 124), so the gateway reports a timeout and not a broken stream.
func TestRunExecTimeoutSendsExit(t *testing.T) {
	home = t.TempDir()
	start := time.Now()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		runExec(r.Context(), c, proto.Open{Kind: proto.KindExec, Script: "while :; do echo x; done", Timeout: 1})
	}))
	defer srv.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	c, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer c.CloseNow()
	for {
		typ, data, err := c.Read(ctx)
		if err != nil {
			t.Fatalf("stream ended without exit: %v", err)
		}
		var m proto.Ctrl
		if typ == websocket.MessageText && json.Unmarshal(data, &m) == nil && m.Type == "exit" {
			if m.Code != 124 || time.Since(start) < time.Second {
				t.Fatalf("exit code %d after %s, want 124 after the 1s timeout (stderr %q)", m.Code, time.Since(start), m.Stderr)
			}
			return
		}
	}
}
