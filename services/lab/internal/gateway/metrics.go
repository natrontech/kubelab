package gateway

import (
	"errors"
	"time"

	"github.com/prometheus/client_golang/prometheus"
)

// Agents are hostile: no label value here comes from a request. Kinds,
// results and reasons are fixed strings chosen by the gateway.
type meters struct {
	terminals     prometheus.Gauge
	scripts       *prometheus.CounterVec   // kind, result
	scriptSeconds *prometheus.HistogramVec // kind
	rejected      *prometheus.CounterVec   // reason
	tapHits       prometheus.Counter
	tapDropped    prometheus.Counter
}

var (
	scriptKinds   = []string{"check", "setup", "wait", "other", "archive", "restore"}
	scriptResults = []string{"ok", "failed", "offline", "error"}
	rejectReasons = []string{"rate_source", "rate_vm", "bad_request", "unknown_vm", "address", "bad_key", "claim"}
)

func newMeters(reg prometheus.Registerer, s *Server) *meters {
	m := &meters{
		terminals: prometheus.NewGauge(prometheus.GaugeOpts{
			Name: "kubelab_gateway_terminals", Help: "Open browser terminals.",
		}),
		scripts: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "kubelab_gateway_scripts_total",
			Help: "Scripts run in environments, by kind and result. failed: the script exited non-zero (a check that did not pass); offline: no agent stream.",
		}, []string{"kind", "result"}),
		scriptSeconds: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Name:    "kubelab_gateway_script_duration_seconds",
			Help:    "Time from the internal API request to the script's end, by kind.",
			Buckets: []float64{0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300, 600},
		}, []string{"kind"}),
		rejected: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "kubelab_gateway_agent_rejected_total", Help: "Refused agent connects, by reason.",
		}, []string{"reason"}),
		tapHits: prometheus.NewCounter(prometheus.CounterOpts{
			Name: "kubelab_gateway_tap_hits_total", Help: "Terminal and saved-file lines that matched an abuse rule (ADR 0026).",
		}),
		tapDropped: prometheus.NewCounter(prometheus.CounterOpts{
			Name: "kubelab_gateway_tap_dropped_total", Help: "Terminal messages, lines, saved files and flag writes the terminal tap skipped to stay within its limits.",
		}),
	}
	for _, k := range scriptKinds {
		m.scriptSeconds.WithLabelValues(k)
		for _, r := range scriptResults {
			m.scripts.WithLabelValues(k, r)
		}
	}
	for _, r := range rejectReasons {
		m.rejected.WithLabelValues(r)
	}
	agents := prometheus.NewGaugeFunc(prometheus.GaugeOpts{
		Name: "kubelab_gateway_agents", Help: "Connected environment agents.",
	}, func() float64 {
		s.mu.Lock()
		defer s.mu.Unlock()
		return float64(len(s.agents))
	})
	// Off after a restart with a missing or broken rules file shows here only.
	tapOn := prometheus.NewGaugeFunc(prometheus.GaugeOpts{
		Name: "kubelab_gateway_tap_on", Help: "1 while the terminal tap has rules, else 0 (ADR 0026).",
	}, func() float64 {
		if s.cfg.TapRules == nil {
			return 0
		}
		return 1
	})
	reg.MustRegister(m.terminals, m.scripts, m.scriptSeconds, m.rejected, m.tapHits, m.tapDropped, tapOn, agents)
	return m
}

// scriptKind maps the caller's kind to a fixed label value.
func scriptKind(k string) string {
	switch k {
	case "check", "setup", "wait":
		return k
	}
	return "other"
}

// outcome classifies a script run: err is the transport error (no stream, a
// broken stream), exit the script's exit code when err is nil.
func outcome(exit int, err error) string {
	switch {
	case errors.Is(err, errOffline) || errors.Is(err, errNoStream):
		return "offline"
	case err != nil:
		return "error"
	case exit != 0:
		return "failed"
	}
	return "ok"
}

func (m *meters) observe(kind string, start time.Time, result string) {
	m.scripts.WithLabelValues(kind, result).Inc()
	m.scriptSeconds.WithLabelValues(kind).Observe(time.Since(start).Seconds())
}
