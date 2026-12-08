package gateway

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/natrontech/kubelab/services/lab/internal/token"
)

// TestTermLimitBeforeLookup: past the limit, /term answers 429 before it asks
// Postgres. The server has no database: a lookup would panic.
func TestTermLimitBeforeLookup(t *testing.T) {
	secret := []byte("test-secret")
	s := New(Config{TermSecret: secret})
	now := time.Now()
	for range 120 {
		s.termByEnv.allow("env1", now)
	}
	tok := token.Sign(secret, "env1", "user1", now.Add(time.Minute))
	w := httptest.NewRecorder()
	s.term(w, httptest.NewRequest("GET", "/term?token="+tok, nil))
	if w.Code != http.StatusTooManyRequests {
		t.Errorf("got %d, want 429", w.Code)
	}
}

// TestPacerCapsATerminal: a second of burst passes at once, more waits, and a
// pause brings the burst back.
func TestPacerCapsATerminal(t *testing.T) {
	var p pacer
	now := time.Now()
	if d := p.wait(termRate, now); d != 0 {
		t.Errorf("burst: wait %v, want 0", d)
	}
	if d := p.wait(termRate, now); d != time.Second {
		t.Errorf("past the burst: wait %v, want 1s", d)
	}
	if d := p.wait(termRate, now.Add(time.Minute)); d != 0 {
		t.Errorf("after a pause: wait %v, want 0", d)
	}
	// Empty frames are not free: a second of them passes, the next one waits.
	var e pacer
	for range termRate / frameCost {
		e.wait(0, now)
	}
	if d := e.wait(0, now); d <= 0 {
		t.Error("empty frames past the burst passed without a wait")
	}
}
