// Package metrics serves Prometheus metrics on a listener of its own. It is
// never the gateway's public listener. It binds to loopback by default.
// Production binds the pod's IPv4 and reaches it only through the guarded
// scrape route (deploy/platform/app/scrape.yaml, ADR 0020).
//
// Labels hold fixed values only (states, sizes, steps, reasons). Never a user,
// VM, environment or address, and never a value an agent sent.
package metrics

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/collectors"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

// Registry returns a registry with the Go runtime and process collectors.
func Registry() *prometheus.Registry {
	r := prometheus.NewRegistry()
	r.MustRegister(collectors.NewGoCollector(), collectors.NewProcessCollector(collectors.ProcessCollectorOpts{}))
	return r
}

// Handler serves GET /metrics and nothing else. A failing collector (the
// database is down) leaves the other metrics readable. One scrape runs at a
// time, so parallel reads cannot take the database pool.
func Handler(g prometheus.Gatherer) http.Handler {
	m := http.NewServeMux()
	m.Handle("GET /metrics", promhttp.HandlerFor(g, promhttp.HandlerOpts{
		ErrorHandling:       promhttp.ContinueOnError,
		ErrorLog:            logger{},
		MaxRequestsInFlight: 1,
		Timeout:             10 * time.Second,
	}))
	return m
}

type logger struct{}

func (logger) Println(v ...any) { slog.Warn("metrics", "err", fmt.Sprint(v...)) }

// Serve listens on addr until ctx ends. An empty addr or "off" turns metrics
// off. A listen error is logged: the lab plane keeps running without metrics.
func Serve(ctx context.Context, addr string, g prometheus.Gatherer) {
	if addr == "" || addr == "off" {
		return
	}
	srv := &http.Server{Addr: addr, Handler: Handler(g), ReadHeaderTimeout: 5 * time.Second}
	go func() {
		<-ctx.Done()
		srv.Close()
	}()
	slog.Info("metrics listening", "addr", addr)
	if err := srv.ListenAndServe(); err != http.ErrServerClosed {
		slog.Error("metrics listener failed, running without metrics", "addr", addr, "err", err)
	}
}
