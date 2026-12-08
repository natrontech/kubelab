package metrics

import (
	"net/http"
	"net/http/httptest"
	"testing"

	dto "github.com/prometheus/client_model/go"
)

// blocking holds a scrape open until release closes.
type blocking struct{ started, release chan struct{} }

func (b blocking) Gather() ([]*dto.MetricFamily, error) {
	close(b.started)
	<-b.release
	return nil, nil
}

func TestHandlerServesOneScrapeAtATime(t *testing.T) {
	g := blocking{started: make(chan struct{}), release: make(chan struct{})}
	srv := httptest.NewServer(Handler(g))
	defer srv.Close()

	first := make(chan int)
	go func() {
		r, err := http.Get(srv.URL + "/metrics")
		if err != nil {
			first <- 0
			return
		}
		r.Body.Close()
		first <- r.StatusCode
	}()
	<-g.started

	r, err := http.Get(srv.URL + "/metrics")
	if err != nil {
		t.Fatal(err)
	}
	r.Body.Close()
	if r.StatusCode != http.StatusServiceUnavailable {
		t.Errorf("second scrape: got %d, want 503", r.StatusCode)
	}
	close(g.release)
	if code := <-first; code != http.StatusOK {
		t.Errorf("first scrape: got %d, want 200", code)
	}
}
