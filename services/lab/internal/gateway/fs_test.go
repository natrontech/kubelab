package gateway

import (
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
)

// Bad requests, oversized writes and floods stop before the database and the VM.
func TestFSRejects(t *testing.T) {
	s := New(Config{InternalToken: "t"})
	h := s.Handler()
	env := `"env_id":"00000000-0000-0000-0000-000000000001","user_id":"u1"`
	post := func(body string) int {
		r := httptest.NewRequest("POST", "/internal/fs", strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer t")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}
	for _, b := range []string{
		`{` + env + `,"op":"exec","path":"~"}`,
		`{` + env + `,"op":"read"}`,
		`{` + env + `,"op":"write","path":"~/a"}`,
		`{` + env + `,"op":"read","path":"~/a","content":"x"}`,
		`{"env_id":"x","user_id":"u1","op":"list","path":"~"}`,
		`{"env_id":"00000000-0000-0000-0000-000000000001","user_id":"a b","op":"list","path":"~"}`,
	} {
		if c := post(b); c != http.StatusBadRequest {
			t.Errorf("%s: %d, want 400", b, c)
		}
	}
	big := base64.StdEncoding.EncodeToString(make([]byte, proto.MaxFile+1))
	if c := post(`{` + env + `,"op":"write","path":"~/a","content":"` + big + `"}`); c != http.StatusRequestEntityTooLarge {
		t.Errorf("big write: %d, want 413", c)
	}
	s.fsBusy["00000000-0000-0000-0000-000000000001"] = fsInFlight
	if c := post(`{` + env + `,"op":"list","path":"~"}`); c != http.StatusTooManyRequests {
		t.Errorf("in flight: %d, want 429", c)
	}
	s.fsByEnv = newLimiter(0, 1e12)
	if c := post(`{` + env + `,"op":"list","path":"~"}`); c != http.StatusTooManyRequests {
		t.Errorf("flood: %d, want 429", c)
	}
}
