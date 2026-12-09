package gateway

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/natrontech/kubelab/services/lab/internal/metrics"
)

// TestMetrics: the metrics listener serves every gateway metric, the public
// mux serves no /metrics, and agent input never becomes a label value.
func TestMetrics(t *testing.T) {
	reg := metrics.Registry()
	s := New(Config{Metrics: reg})
	pub := s.Handler()

	rec := httptest.NewRecorder()
	pub.ServeHTTP(rec, httptest.NewRequest("GET", "/metrics", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("public GET /metrics: %d, want 404", rec.Code)
	}

	// Junk from a would-be agent: counted under a fixed reason, never echoed.
	junk := "x-unbounded-label-" + strings.Repeat("a", 40)
	for _, h := range []http.Header{
		{"X-Kubelab-Vm": {junk}, "Authorization": {"Bearer k"}},
		{"X-Kubelab-Vm": {"00000000-0000-0000-0000-000000000000"}},
	} {
		req := httptest.NewRequest("GET", "/agent/connect", nil)
		req.Header = h
		rec = httptest.NewRecorder()
		pub.ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("connect with %v: %d, want 403", h, rec.Code)
		}
	}
	// A kind the internal API caller made up counts as other.
	s.m.observe(scriptKind(junk), time.Now(), "ok")

	rec = httptest.NewRecorder()
	metrics.Handler(reg).ServeHTTP(rec, httptest.NewRequest("GET", "/metrics", nil))
	body := rec.Body.String()
	if rec.Code != http.StatusOK {
		t.Fatalf("metrics: %d %s", rec.Code, body)
	}
	for _, want := range []string{
		"kubelab_gateway_agents 0",
		"kubelab_gateway_terminals 0",
		"kubelab_gateway_tap_on 0",
		`kubelab_gateway_scripts_total{kind="check",result="failed"} 0`,
		`kubelab_gateway_script_duration_seconds_bucket{kind="archive",le="+Inf"} 0`,
		`kubelab_gateway_agent_rejected_total{reason="bad_request"} 2`,
		`kubelab_gateway_agent_rejected_total{reason="rate_source"} 0`,
		`kubelab_gateway_scripts_total{kind="other",result="ok"} 1`,
		"go_goroutines",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("metrics lack %q", want)
		}
	}
	if strings.Contains(body, junk) {
		t.Error("agent input became a label value")
	}
}

func TestOutcome(t *testing.T) {
	for _, c := range []struct {
		exit int
		err  error
		want string
	}{
		{0, nil, "ok"},
		{1, nil, "failed"},
		{0, errOffline, "offline"},
		{0, errNoStream, "offline"},
		{0, errors.New("stream ended without exit"), "error"},
	} {
		if got := outcome(c.exit, c.err); got != c.want {
			t.Errorf("outcome(%d, %v) = %s, want %s", c.exit, c.err, got, c.want)
		}
	}
}
