// lab is the KubeLab lab plane: orchestrator, gateway and the in-VM agent.
// Configuration comes from environment variables (see README.md).
package main

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"

	"github.com/natrontech/kubelab/services/lab/internal/agent"
	"github.com/natrontech/kubelab/services/lab/internal/check"
	"github.com/natrontech/kubelab/services/lab/internal/driver"
	"github.com/natrontech/kubelab/services/lab/internal/gateway"
	"github.com/natrontech/kubelab/services/lab/internal/meter"
	"github.com/natrontech/kubelab/services/lab/internal/metrics"
	"github.com/natrontech/kubelab/services/lab/internal/orchestrator"
	"github.com/natrontech/kubelab/services/lab/internal/tap"
)

var version = "dev"

func main() {
	// The alert "Orchestrator errors" matches the start of this handler's lines (alert.go).
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stderr, nil)))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: lab orchestrator|gateway|agent|meter|check|sweep|provider-check|version")
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "orchestrator":
		err = runOrchestrator(ctx, false)
	case "sweep":
		err = runOrchestrator(ctx, true)
	case "gateway":
		err = runGateway(ctx)
	case "agent":
		err = agent.Run(ctx, agent.Config{
			Gateway: env("KUBELAB_GATEWAY", ""), VM: env("KUBELAB_VM", ""),
			BootKey: env("KUBELAB_BOOT_KEY", ""), KeyFile: env("KUBELAB_KEY_FILE", "/var/lib/kubelab/agent.key"),
		})
	case "meter":
		// In the egress pod (ADR 0021): what each learner VM asks of the proxy and resolver.
		err = meter.Main(ctx)
	case "check":
		// In the learner VM: a check spec on stdin, results as JSON on stdout (ADR 0005).
		err = check.Run(ctx, os.Stdin, os.Stdout)
	case "provider-check":
		// Weekly maintenance (ADR 0008): one line per problem, exit 1 if any.
		var problems []string
		problems, err = driver.CheckHetzner(ctx, map[string]string{"token": must("HCLOUD_TOKEN"),
			"location": os.Getenv("HCLOUD_LOCATION"), "types": os.Getenv("HCLOUD_TYPES"), "image": os.Getenv("HCLOUD_IMAGE")})
		for _, p := range problems {
			fmt.Println(p)
		}
		if err == nil && len(problems) > 0 {
			os.Exit(1)
		}
	case "version":
		fmt.Println(version)
	default:
		err = fmt.Errorf("unknown command %q", os.Args[1])
	}
	if err != nil && ctx.Err() == nil {
		slog.Error("exit", "err", err)
		os.Exit(1)
	}
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func must(k string) string {
	v := os.Getenv(k)
	if v == "" {
		slog.Error("missing environment variable", "name", k)
		os.Exit(1)
	}
	return v
}

func db(ctx context.Context) *pgxpool.Pool {
	p, err := pgxpool.New(ctx, must("DATABASE_URL"))
	if err != nil {
		slog.Error("database", "err", err)
		os.Exit(1)
	}
	return p
}

func runOrchestrator(ctx context.Context, sweepOnly bool) error {
	cfg := map[string]string{
		"token": os.Getenv("HCLOUD_TOKEN"), "owner": env("LAB_OWNER", "kubelab-local"),
		"image": os.Getenv("HCLOUD_IMAGE"), "firewall": os.Getenv("HCLOUD_FIREWALL"),
		"location": os.Getenv("HCLOUD_LOCATION"), "types": os.Getenv("HCLOUD_TYPES"),
		"gateway_ip": os.Getenv("HCLOUD_GATEWAY_IPV6"), "egress_ip": os.Getenv("HCLOUD_EGRESS_IPV6"), "mirror": os.Getenv("HCLOUD_MIRROR_HOST"),
	}
	if d := os.Getenv("LAB_DOCKER_IMAGE"); d != "" {
		cfg["image"] = d
	}
	drv, err := driver.New(env("LAB_DRIVER", "docker"), cfg)
	if err != nil {
		return err
	}
	minPool := map[string]int{}
	for _, kv := range strings.Split(env("LAB_MIN_POOL", "small=1"), ",") {
		k, v, _ := strings.Cut(kv, "=")
		if minPool[k], err = strconv.Atoi(v); err != nil {
			return fmt.Errorf("LAB_MIN_POOL %q: %w", kv, err)
		}
	}
	// A typo must not fall back silently to the cap of 20 in orchestrator.New.
	maxVMs, err := strconv.Atoi(env("LAB_MAX_VMS", "10"))
	if err != nil || maxVMs < 1 {
		return fmt.Errorf("LAB_MAX_VMS: want a positive number")
	}
	boot, err := time.ParseDuration(env("LAB_BOOT", "1m"))
	if err != nil {
		return fmt.Errorf("LAB_BOOT: %w", err)
	}
	pool := db(ctx)
	killFile := env("LAB_KILL_FILE", "/tmp/kubelab-paused")
	// Kill switch: a file on the host, or the 'labs_paused' setting from the admin page.
	paused := func() bool {
		if _, err := os.Stat(killFile); err == nil {
			return true
		}
		var v string
		err := pool.QueryRow(ctx, `SELECT value FROM setting WHERE key = 'labs_paused'`).Scan(&v)
		return err == nil && v == "true"
	}
	reg := metrics.Registry()
	if os.Getenv("LAB_METER_URL") != "" && os.Getenv("LAB_METER_TOKEN") == "" {
		slog.Warn("LAB_METER_URL is set but LAB_METER_TOKEN is not: no traffic counts and no flags (ADR 0021)")
	}
	// A Slack incoming webhook. The URL is the secret: never log it, nor a parse error that contains it.
	hook := strings.TrimSpace(os.Getenv("LAB_ALERT_WEBHOOK"))
	if u, err := url.Parse(hook); hook != "" && (err != nil || u.Scheme != "https" || u.Host != "hooks.slack.com" || u.User != nil) {
		slog.Error("LAB_ALERT_WEBHOOK is not a Slack incoming webhook (https://hooks.slack.com/...): no alerts")
		hook = ""
	}
	o := orchestrator.New(orchestrator.Config{
		DB: pool, Driver: drv,
		GatewayPublic: must("LAB_GATEWAY_PUBLIC"), GatewayAPI: must("LAB_GATEWAY_API"),
		InternalToken: must("LAB_INTERNAL_TOKEN"), MinPool: minPool, MaxVMs: maxVMs, Boot: boot,
		Paused: paused, Metrics: reg, MeterURL: os.Getenv("LAB_METER_URL"), MeterToken: os.Getenv("LAB_METER_TOKEN"),
		AlertWebhook: hook, LogsURL: strings.TrimRight(os.Getenv("LAB_LOGS_URL"), "/"),
	})
	if sweepOnly {
		n, err := o.Sweep(ctx)
		fmt.Println("swept", n)
		return err // a refused sweep exits 1 with the reason
	}
	// Loopback by default: no Service, no Ingress, port-forward only.
	go metrics.Serve(ctx, env("LAB_METRICS_ADDR", "127.0.0.1:9090"), reg)
	slog.Info("orchestrator started", "driver", drv.Name(), "version", version, "alerts", hook != "", "log_alerts", hook != "" && os.Getenv("LAB_LOGS_URL") != "")
	return o.Run(ctx)
}

// tapRules loads the terminal tap's rules (ADR 0026). In production the file is
// the optional Secret kubelab-tap-rules, so its presence is the switch. No file
// or a broken one leaves the tap off: a tripwire must not keep the gateway down.
func tapRules(path string) *tap.Rules {
	if path == "" {
		return nil
	}
	rules, err := tap.Load(path)
	if errors.Is(err, fs.ErrNotExist) {
		slog.Info("terminal tap off: no rules file")
		return nil
	}
	if err != nil {
		slog.Error("terminal tap off: the rules do not load", "err", err)
		return nil
	}
	slog.Info("terminal tap on")
	return rules
}

func runGateway(ctx context.Context) error {
	reg := metrics.Registry()
	cfg := gateway.Config{
		DB: db(ctx), TermSecret: []byte(must("LAB_TERMINAL_SECRET")), InternalToken: must("LAB_INTERNAL_TOKEN"),
		Origins:    strings.Split(env("LAB_ORIGINS", "localhost:5173"), ","),
		TrustProxy: env("LAB_TRUST_PROXY", "") == "true",
		Bucket:     env("S3_BUCKET", "kubelab-ch-archives"),
		Metrics:    reg,
	}
	cfg.TapRules = tapRules(os.Getenv("LAB_TAP_RULES"))
	if ep := os.Getenv("S3_ENDPOINT"); ep != "" {
		u, err := url.Parse(ep)
		if err != nil {
			return err
		}
		cfg.S3, err = minio.New(u.Host, &minio.Options{
			Creds:  credentials.NewStaticV4(os.Getenv("S3_ACCESS_KEY"), os.Getenv("S3_SECRET_KEY"), ""),
			Secure: u.Scheme == "https", Region: env("S3_REGION", "fsn1"),
		})
		if err != nil {
			return err
		}
		if ok, _ := cfg.S3.BucketExists(ctx, cfg.Bucket); !ok && env("S3_CREATE_BUCKET", "") == "true" {
			if err := cfg.S3.MakeBucket(ctx, cfg.Bucket, minio.MakeBucketOptions{}); err != nil {
				return err
			}
		}
	}
	gw := gateway.New(cfg)
	// Its own listener, loopback by default. The public one (LAB_ADDR) never serves /metrics.
	go metrics.Serve(ctx, env("LAB_METRICS_ADDR", "127.0.0.1:9091"), reg)
	go func() {
		for t := time.NewTicker(time.Hour); ; {
			if n, err := gw.PruneArchives(ctx); err != nil {
				slog.Error("prune of saved labs and evidence stopped", "count", n, "err", err)
			} else if n > 0 {
				slog.Info("pruned saved labs of deleted accounts and old evidence", "count", n)
			}
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
		}
	}()
	srv := &http.Server{Addr: env("LAB_ADDR", ":8081"), Handler: gw.Handler(), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		<-ctx.Done()
		sctx, c := context.WithTimeout(context.Background(), 10*time.Second)
		defer c()
		srv.Shutdown(sctx)
	}()
	slog.Info("gateway listening", "addr", srv.Addr, "version", version)
	if err := srv.ListenAndServe(); err != http.ErrServerClosed {
		return err
	}
	return nil
}
