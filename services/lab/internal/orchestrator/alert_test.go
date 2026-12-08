package orchestrator

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/natrontech/kubelab/services/lab/internal/driver"
)

// count runs one alert's query. The shared test database may hold other
// rows, so each test compares against a count taken before its inserts.
func count(t *testing.T, o *O, i int) int {
	t.Helper()
	n, err := o.count(context.Background(), i)
	if err != nil {
		t.Fatal(err)
	}
	return n
}

func alertIndex(t *testing.T, title string) int {
	for i, a := range alerts {
		if a.title == title {
			return i
		}
	}
	t.Fatalf("no alert %q", title)
	return 0
}

// alertEnv inserts a lab for a throwaway user and removes both afterwards.
func alertEnv(t *testing.T, o *O, state, errText, stoppedAgo, updatedAgo string) {
	t.Helper()
	ctx := context.Background()
	u := "alert-test-" + strings.ReplaceAll(t.Name(), "/", "-") + "-" + errText + state + stoppedAgo + updatedAgo
	if _, err := o.cfg.DB.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ($1, 'Alert test', md5($1) || '@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`, u); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		o.cfg.DB.Exec(ctx, `DELETE FROM environment WHERE user_id = $1`, u)
		o.cfg.DB.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, u)
	})
	_, err := o.cfg.DB.Exec(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, state, error, stopped_at, expires_at, last_activity_at, updated_at)
		VALUES ($1, 'alert-test', false, 10, $2, nullif($3, ''), now() - nullif($4, '')::interval, now() + interval '1 hour', now(), now() - $5::interval)`,
		u, state, errText, stoppedAgo, updatedAgo)
	if err != nil {
		t.Fatal(err)
	}
}

// 2026-12-08: a broken snapshot booted no VM for 9 hours, and reap deleted
// each one as never ready. Rebuilds from that snapshot fail the same way.
func TestAlertCountsVMsThatNeverBooted(t *testing.T) {
	o := New(Config{DB: testDB(t)})
	ctx := context.Background()
	i := alertIndex(t, "New lab VMs do not boot")
	before := count(t, o, i)
	for _, r := range []struct{ reason, ago string }{
		{"boot_failed", "1 minute"}, {"rebuild_failed", "29 minutes"},
		{"boot_failed", "31 minutes"}, {"silent", "1 minute"}, // neither counts
	} {
		_, err := o.cfg.DB.Exec(ctx, `INSERT INTO pool_log (at, size, action, reason, idle, busy, target, lambda, reserved, min_pool)
			VALUES (now() - $2::interval, 'alert-test', 'delete', $1, 0, 0, 0, 0, 0, 0)`, r.reason, r.ago)
		if err != nil {
			t.Fatal(err)
		}
	}
	if n := count(t, o, i) - before; n != 2 {
		t.Fatalf("counted %d new VMs that never booted, want 2", n)
	}
}

func TestAlertCountsLabsThatDidNotStart(t *testing.T) {
	o := New(Config{DB: testDB(t)})
	i := alertIndex(t, "Labs do not start")
	before := count(t, o, i)
	alertEnv(t, o, "stopped", "did not start in time", "1 minute", "1 minute")
	alertEnv(t, o, "stopped", "did not start in time", "1 minute", "1 minute") // the same learner again
	alertEnv(t, o, "stopping", "cluster did not start", "", "0 minutes")       // stopped_at comes with release
	alertEnv(t, o, "stopped", "did not start in time", "40 minutes", "40 minutes")
	alertEnv(t, o, "stopped", "idle", "1 minute", "1 minute")
	if n := count(t, o, i) - before; n != 2 {
		t.Fatalf("counted %d new learners whose lab did not start, want 2", n)
	}
}

func TestAlertCountsLabsWithoutAVM(t *testing.T) {
	o := New(Config{DB: testDB(t)})
	i := alertIndex(t, "Labs get no VM")
	before := count(t, o, i)
	alertEnv(t, o, "failed", "no capacity", "", "1 minute")
	alertEnv(t, o, "failed", "no capacity", "", "29 minutes")
	alertEnv(t, o, "failed", "no capacity", "", "31 minutes")
	alertEnv(t, o, "stopped", "did not start in time", "1 minute", "1 minute")
	if n := count(t, o, i) - before; n != 2 {
		t.Fatalf("counted %d new labs without a VM, want 2", n)
	}
}

// The test database archives no WAL (archive_mode off), so nothing can fail:
// this only proves that the orchestrator may run the query.
func TestAlertReadsTheWALArchiver(t *testing.T) {
	o := New(Config{DB: testDB(t)})
	if n := count(t, o, alertIndex(t, "WAL archiving fails")); n != 0 {
		t.Fatalf("counted %d failing archivers on a database that archives nothing", n)
	}
}

func TestAlertCountsLabsStuckStopping(t *testing.T) {
	o := New(Config{DB: testDB(t)})
	i := alertIndex(t, "Labs hang in stopping")
	before := count(t, o, i)
	alertEnv(t, o, "stopping", "idle", "31 minutes", "31 minutes")
	alertEnv(t, o, "stopping", "session limit", "5 minutes", "5 minutes")
	if n := count(t, o, i) - before; n != 1 {
		t.Fatalf("counted %d new labs stuck in stopping, want 1", n)
	}
}

// stuck lists two servers no VM row knows and deletes neither.
type stuck struct{ driver.Driver }

func (stuck) List(context.Context) ([]driver.Server, error) {
	return []driver.Server{{ID: "alert-test-1"}, {ID: "alert-test-2"}}, nil
}
func (stuck) Delete(context.Context, string) error { return errors.New("stuck") }

// The alert reads what the sweep reported: Sweep, then the status row, then the count.
func TestAlertCountsServersTheSweepLeft(t *testing.T) {
	o := New(Config{DB: testDB(t), Driver: stuck{}})
	ctx := context.Background()
	i := alertIndex(t, "Servers without a record stay")
	// The status row is one per database: put back what a local orchestrator wrote.
	var was *string
	o.cfg.DB.QueryRow(ctx, `SELECT value FROM setting WHERE key = 'orchestrator_status'`).Scan(&was)
	t.Cleanup(func() {
		if was == nil {
			o.cfg.DB.Exec(ctx, `DELETE FROM setting WHERE key = 'orchestrator_status'`)
		} else {
			o.cfg.DB.Exec(ctx, `UPDATE setting SET value = $1 WHERE key = 'orchestrator_status'`, *was)
		}
	})
	if err := o.report(ctx); err != nil {
		t.Fatal(err)
	}
	if n := count(t, o, i); n != 0 {
		t.Fatalf("counted %d servers before the first sweep, want 0", n)
	}
	o.Sweep(ctx)
	if err := o.report(ctx); err != nil {
		t.Fatal(err)
	}
	if n := count(t, o, i); n != 2 {
		t.Fatalf("counted %d servers the sweep left, want 2", n)
	}
}

func TestAlertCountsProviderErrorsIn15Minutes(t *testing.T) {
	o := New(Config{})
	t0 := time.Now()
	if n := o.providerErrorsSince(t0); n != 0 {
		t.Fatalf("start: %d", n)
	}
	o.m.providerErrors.WithLabelValues("create").Add(4)
	o.m.providerErrors.WithLabelValues("delete").Add(2)
	if n := o.providerErrorsSince(t0.Add(time.Minute)); n != 6 {
		t.Fatalf("after 6 errors: %d", n)
	}
	if n := o.providerErrorsSince(t0.Add(17 * time.Minute)); n != 0 {
		t.Fatalf("17 minutes later: %d, want 0", n)
	}
}

// Slack hears of a red check once and of its recovery once, never every
// minute. A failed post leaves the state as it was, so the next minute retries.
func TestAlertPostsOncePerTransition(t *testing.T) {
	var posts []string
	fail := false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var m struct{ Text string }
		json.NewDecoder(r.Body).Decode(&m)
		posts = append(posts, m.Text)
		if fail {
			w.WriteHeader(http.StatusInternalServerError)
		}
	}))
	defer srv.Close()
	o := New(Config{AlertWebhook: srv.URL})
	ctx := context.Background()
	quiet := make([]int, len(alerts))
	broken := append([]int{}, quiet...)
	broken[alertIndex(t, "New lab VMs do not boot")] = 3

	o.notify(ctx, broken)
	o.notify(ctx, broken)
	if len(posts) != 1 || !strings.Contains(posts[0], "New lab VMs do not boot") || !strings.Contains(posts[0], "3 VMs") {
		t.Fatalf("posts after two red minutes: %q", posts)
	}
	unknown := append([]int{}, quiet...)
	unknown[alertIndex(t, "New lab VMs do not boot")] = -1 // query failed: no news
	o.notify(ctx, unknown)
	o.notify(ctx, quiet)
	o.notify(ctx, quiet)
	if len(posts) != 2 || !strings.Contains(posts[1], "New lab VMs do not boot") || strings.Contains(posts[1], "3 VMs") {
		t.Fatalf("posts after recovery: %q", posts)
	}

	fail = true
	o.notify(ctx, broken)
	fail = false
	o.notify(ctx, broken)
	o.notify(ctx, broken)
	if len(posts) != 4 || posts[3] != posts[2] {
		t.Fatalf("a failed post was not retried once: %q", posts)
	}
}
