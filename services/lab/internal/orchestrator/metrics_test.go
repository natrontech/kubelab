package orchestrator

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/metrics"
)

// TestMetrics: /metrics on the metrics listener serves every orchestrator
// metric, with VM and pool counts read from Postgres.
func TestMetrics(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set")
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	// A size no pool uses and a paid hour ahead: an orchestrator running
	// against the same database (make demo) leaves this row alone.
	var vm string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until)
		VALUES ('docker', 'metrics-test', 'ready', 'x', now() + interval '1 hour') RETURNING id::text`).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id::text = $1`, vm)

	reg := metrics.Registry()
	New(Config{DB: db, MinPool: map[string]int{"metrics-test": 2}, Metrics: reg})
	rec := httptest.NewRecorder()
	metrics.Handler(reg).ServeHTTP(rec, httptest.NewRequest("GET", "/metrics", nil))
	body := rec.Body.String()
	if rec.Code != http.StatusOK {
		t.Fatalf("metrics: %d %s", rec.Code, body)
	}
	for _, want := range []string{
		`kubelab_vms{size="metrics-test",state="ready"} 1`,
		`kubelab_vms{size="metrics-test",state="booting"} 0`,
		`kubelab_pool_ready{size="metrics-test"} 1`,
		`kubelab_pool_target{size="metrics-test"} 2`,
		`kubelab_environments{state="requested"}`,
		`kubelab_environments{state="ready"}`,
		"kubelab_learner_firewall_ok 1",
		"kubelab_labs_paused 0",
		`kubelab_provider_errors_total{op="create"} 0`,
		`kubelab_reconcile_errors_total{step="assign"} 0`,
		`kubelab_environment_failures_total{reason="no_capacity"} 0`,
		"kubelab_environment_ready_seconds_count 0",
		"kubelab_sweeper_deleted_total 0",
		"kubelab_vms_reaped_total 0",
		"process_start_time_seconds",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("metrics lack %q", want)
		}
	}
	if strings.Contains(body, vm) {
		t.Error("a VM id became a label value")
	}
}
