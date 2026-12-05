// kubelab-demo is the small web app that exercises run, build and break. It needs
// no registry: every learner VM has the static binary as /usr/local/bin/kubelab-demo,
// and the release also publishes it as ghcr.io/natrontech/kubelab-demo.
//
//	GET /         "kubelab-demo <VERSION> on <hostname>" and MESSAGE, one line each
//	GET /healthz  200 while the process runs (liveness)
//	GET /readyz   200 once READY_DELAY seconds passed and /tmp/unready does not exist
//
// Environment: PORT (8080), VERSION (1), MESSAGE, READY_DELAY (0).
// `kubelab-demo -healthcheck` asks /healthz and exits 0 or 1, for a HEALTHCHECK
// in an image without curl.
package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"
)

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func handler(version, message string, readyAt time.Time, unready string) http.Handler {
	host, _ := os.Hostname()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "kubelab-demo %s on %s\n%s\n", version, host, message)
	})
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "ok")
	})
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if _, err := os.Stat(unready); err == nil || time.Now().Before(readyAt) {
			http.Error(w, "not ready", http.StatusServiceUnavailable)
			return
		}
		fmt.Fprintln(w, "ready")
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// %q and the escaped path: a request cannot forge a log line.
		log.Printf("%s %s %q", r.RemoteAddr, r.Method, r.URL.EscapedPath())
		mux.ServeHTTP(w, r)
	})
}

func main() {
	log.SetFlags(log.LstdFlags | log.LUTC)
	port := env("PORT", "8080")
	if len(os.Args) > 1 && os.Args[1] == "-healthcheck" {
		c := http.Client{Timeout: 3 * time.Second}
		r, err := c.Get("http://127.0.0.1:" + port + "/healthz")
		if err != nil || r.StatusCode != http.StatusOK {
			os.Exit(1)
		}
		return
	}
	delay, err := strconv.Atoi(env("READY_DELAY", "0"))
	if err != nil || delay < 0 {
		log.Fatalf("READY_DELAY must be a number of seconds, got %q", os.Getenv("READY_DELAY"))
	}
	version := env("VERSION", "1")
	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           handler(version, env("MESSAGE", "Hello from KubeLab"), time.Now().Add(time.Duration(delay)*time.Second), "/tmp/unready"),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	// As PID 1 in a container, a signal without a handler does nothing: stop on TERM and INT.
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)
	defer stop()
	go func() {
		<-ctx.Done()
		sctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = srv.Shutdown(sctx)
	}()
	log.Printf("kubelab-demo %s listening on :%s", version, port)
	if err := srv.ListenAndServe(); err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
