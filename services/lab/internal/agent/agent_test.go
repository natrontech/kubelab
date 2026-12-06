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

// execStream runs script through runExec, starts reading after wait and
// returns the stdout bytes received, the exit frame and the time it took.
func execStream(t *testing.T, script string, wait time.Duration, timeout ...int) (int, proto.Ctrl, time.Duration) {
	t.Helper()
	home = t.TempDir()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		runExec(r.Context(), c, proto.Open{Kind: proto.KindExec, Script: script, Timeout: append(timeout, 60)[0]})
	}))
	defer srv.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	start := time.Now()
	c, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer c.CloseNow()
	time.Sleep(wait)
	n := 0
	for {
		typ, data, err := c.Read(ctx)
		if err != nil {
			t.Fatalf("stream ended without exit after %d bytes: %v", n, err)
		}
		if typ == websocket.MessageBinary {
			n += len(data)
			continue
		}
		var m proto.Ctrl
		if json.Unmarshal(data, &m) == nil && m.Type == "exit" {
			return n, m, time.Since(start)
		}
	}
}

// Stdout still streams after the script exited, and the reader stalls for
// longer than the exit grace (the gateway uploading a 16 MiB part of an
// archive while the last bytes of tar wait in the socket). Every byte still
// arrives, with the script's own exit code. The background writer makes the
// stall deterministic; with tar the window depends on socket buffer sizes.
func TestRunExecWaitsForASlowReader(t *testing.T) {
	const size = 8 << 20
	n, m, _ := execStream(t, "head -c 8388608 /dev/zero &", 5*time.Second)
	if n != size || m.Code != 0 {
		t.Fatalf("got %d of %d bytes, exit %d (stderr %q): want all of it and 0", n, size, m.Code, m.Stderr)
	}
}

// A background process that keeps stdout open, silent, does not hold the exit
// frame: it goes out once stdout has been silent for a few seconds.
func TestRunExecIgnoresABackgroundStdout(t *testing.T) {
	_, m, took := execStream(t, "sleep 20 & echo started", 0)
	if m.Code != 0 || took > 10*time.Second {
		t.Fatalf("exit %d after %s: want 0 within seconds", m.Code, took)
	}
}

// A background process that never stops writing does not hold the exit frame
// past the script's timeout, and a stream cut there is no success.
func TestRunExecEndsAChattyBackgroundAtTheTimeout(t *testing.T) {
	_, m, took := execStream(t, "(while :; do echo x; sleep 1; done) &", 0, 2)
	if m.Code != 124 || took > 6*time.Second {
		t.Fatalf("exit %d after %s: want 124 at the 2 s timeout", m.Code, took)
	}
}
