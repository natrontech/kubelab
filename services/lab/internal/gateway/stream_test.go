package gateway

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/natrontech/kubelab/services/lab/internal/token"
)

// TestLateStreamFailsTheDial: the agent runs its script once its dial succeeds,
// so a stream open gave up on is refused before the handshake.
func TestLateStreamFailsTheDial(t *testing.T) {
	s := New(Config{})
	s.agents["vm"] = &agentConn{keyHash: token.Hash("key")}
	req := func(id string) *http.Request {
		r := httptest.NewRequest("GET", "/agent/stream?id="+id, nil)
		r.Header.Set("Authorization", "Bearer key")
		r.Header.Set("X-Kubelab-Vm", "vm")
		return r
	}

	s.pending["late"] = &pending{vm: "vm", ch: make(chan streamConn, 1), done: true}
	w := httptest.NewRecorder()
	s.agentStream(w, req("late"))
	if w.Code != http.StatusGone {
		t.Errorf("late stream: %d, want 410 before any handshake", w.Code)
	}

	// A failed handshake still answers open, which then tries again.
	p := &pending{vm: "vm", ch: make(chan streamConn, 1)}
	s.pending["broken"] = p
	s.agentStream(httptest.NewRecorder(), req("broken")) // not a websocket request
	if sc := <-p.ch; sc.c != nil || !p.done {
		t.Errorf("broken handshake: stream %v, done %v; want an empty stream and done", sc.c, p.done)
	}
}

// TestHoldCaps: terminals and file requests per environment stop at the cap.
func TestHoldCaps(t *testing.T) {
	s := New(Config{})
	var frees []func()
	for range maxTerminals {
		f := s.hold(s.termBusy, "env", maxTerminals)
		if f == nil {
			t.Fatal("refused below the cap")
		}
		frees = append(frees, f)
	}
	if s.hold(s.termBusy, "env", maxTerminals) != nil {
		t.Error("allowed past the cap")
	}
	for _, f := range frees {
		f()
	}
	if len(s.termBusy) != 0 {
		t.Errorf("slots left behind: %v", s.termBusy)
	}
}
