package orchestrator

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/driver"
)

func testDB(t *testing.T) *pgxpool.Pool {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set")
	}
	db, err := pgxpool.New(context.Background(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	// Recycle and reap log their decisions: keep test sizes off /admin/system.
	t.Cleanup(func() { db.Exec(context.Background(), `DELETE FROM pool_log WHERE size LIKE '%-test'`) })
	return db
}

// TestReleaseLeavesAMovedVMAlone: a stop that recycled its VM but died before it
// wrote 'stopped' must neither archive nor rebuild the VM's next learner.
func TestReleaseLeavesAMovedVMAlone(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	for _, u := range []string{"release-test-old", "release-test-new"} {
		if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES ($1, 'Release test', $1 || '@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`, u); err != nil {
			t.Fatal(err)
		}
		defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, u)
		defer db.Exec(ctx, `DELETE FROM environment WHERE user_id = $1`, u)
	}
	var vm, next, old string
	err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until)
		VALUES ('docker', 'release-test', 'ready', 'x', now() + interval '1 hour') RETURNING id::text`).Scan(&vm)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id = $1::uuid`, vm)
	insert := `INSERT INTO environment (user_id, size, persist, idle_minutes, state, vm_id, ready_at, stopped_at, expires_at, last_activity_at)
		VALUES ($1, 'release-test', true, 10, $2, $3::uuid, now(), $4, now() + interval '1 hour', now()) RETURNING id::text`
	if err := db.QueryRow(ctx, insert, "release-test-new", "ready", vm, nil).Scan(&next); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(ctx, `UPDATE vm SET env_id = $2::uuid WHERE id = $1::uuid`, vm, next); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow(ctx, insert, "release-test-old", "stopping", vm, time.Now()).Scan(&old); err != nil {
		t.Fatal(err)
	}

	// No gateway and no driver: touching the VM would fail or panic.
	if err := New(Config{DB: db, Driver: &recorder{}}).release(ctx); err != nil {
		t.Fatal(err)
	}
	var state string
	for range 50 {
		db.QueryRow(ctx, `SELECT state FROM environment WHERE id = $1::uuid`, old).Scan(&state)
		if state == "stopped" {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	if state != "stopped" {
		t.Fatalf("old environment is %q, want stopped", state)
	}
	var owner, vmState string
	db.QueryRow(ctx, `SELECT coalesce(env_id::text,''), state FROM vm WHERE id = $1::uuid`, vm).Scan(&owner, &vmState)
	if owner != next || vmState != "ready" {
		t.Errorf("VM went to %q in state %q; want it left with the next learner, ready", owner, vmState)
	}
}

type noCapacity struct {
	driver.Driver
	calls int
}

func (d *noCapacity) Name() string { return "docker" }

func (d *noCapacity) Create(context.Context, string, driver.Boot) (string, string, error) {
	d.calls++
	return "", "", errors.New("resource_unavailable")
}

// TestCreateBacksOff: a provider out of capacity is not asked again every tick.
func TestCreateBacksOff(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	defer db.Exec(ctx, `DELETE FROM vm WHERE size = 'backoff-test'`)
	d := &noCapacity{}
	o := New(Config{DB: db, Driver: d, MaxVMs: 1 << 20})
	for range 3 {
		o.createVM(ctx, "backoff-test", "")
	}
	if d.calls != 1 {
		t.Errorf("provider asked %d times, want 1", d.calls)
	}
	if b := o.cooldown["backoff-test"]; b.wait != 10*time.Second {
		t.Errorf("first wait %v, want 10s", b.wait)
	}
	b := backoff{}
	for range 10 {
		b = b.next(time.Now())
	}
	if b.wait != 5*time.Minute {
		t.Errorf("wait grows to %v, want at most 5m", b.wait)
	}
}

// TestArchiveRetry: a busy gateway (429) waits its turn without starting the
// clock; a real failure retries, then gives up and says the work was not saved.
// stoppingEnv is a saved lab of user u that was stopped and waits for its archive.
func stoppingEnv(t *testing.T, db *pgxpool.Pool, u string) (env string) {
	ctx := context.Background()
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ($1, 'Archive test', $1 || '@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`, u); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, u) })
	var vm string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until)
		VALUES ('docker', 'archive-test', 'ready', 'x', now() + interval '1 hour') RETURNING id::text`).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM vm WHERE id = $1::uuid`, vm) })
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, state, vm_id, ready_at, stopped_at, expires_at, last_activity_at)
		VALUES ($1, 'archive-test', true, 10, 'stopping', $2::uuid, now(), now(), now() + interval '1 hour', now()) RETURNING id::text`, u, vm).Scan(&env); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM environment WHERE user_id = $1`, u) })
	db.Exec(ctx, `UPDATE vm SET env_id = $2::uuid WHERE id = $1::uuid`, vm, env)
	return env
}

func TestArchiveRetry(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	env := stoppingEnv(t, db, "archive-test")

	var code atomic.Int32
	gw := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(int(code.Load())) }))
	defer gw.Close()
	// Paused: no rebuild, so the VM is deleted.
	o := New(Config{DB: db, Driver: &recorder{}, GatewayAPI: gw.URL, Paused: func() bool { return true }})
	pass := func() (state string, persist, clock bool) {
		if err := o.release(ctx); err != nil {
			t.Fatal(err)
		}
		for range 50 {
			if _, busy := o.inflight.Load(env); !busy {
				break
			}
			time.Sleep(50 * time.Millisecond)
		}
		db.QueryRow(ctx, `SELECT state, persist FROM environment WHERE id = $1::uuid`, env).Scan(&state, &persist)
		_, clock = o.archiveErr.Load(env)
		return
	}

	code.Store(http.StatusTooManyRequests)
	if state, _, clock := pass(); state != "stopping" || clock {
		t.Errorf("busy: %s, clock started %v; want stopping, no clock", state, clock)
	}
	code.Store(http.StatusServiceUnavailable)
	if state, _, clock := pass(); state != "stopping" || !clock {
		t.Errorf("failure: %s, clock started %v; want stopping, clock", state, clock)
	}
	defer func(d time.Duration) { archiveRetry = d }(archiveRetry)
	archiveRetry = 0
	if state, persist, clock := pass(); state != "stopped" || persist || clock {
		t.Errorf("gave up: %s, persist %v, clock %v; want stopped, not saved, clock cleared", state, persist, clock)
	}
}

// TestArchiveFailsForGood: some answers will not change, so the stop does not wait
// out the retries and the lab is free again at once, marked unsaved. 501: no object
// storage (dev), nothing can be saved. 504: the stream stalled or used its whole
// timeout, and a second try would hold an archive slot that long again.
func TestArchiveFailsForGood(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	for code, user := range map[int]string{http.StatusNotImplemented: "archive-501-test", http.StatusGatewayTimeout: "archive-504-test"} {
		env := stoppingEnv(t, db, user)
		gw := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(code)
		}))
		defer gw.Close()
		o := New(Config{DB: db, Driver: &recorder{}, GatewayAPI: gw.URL, Paused: func() bool { return true }})
		if err := o.release(ctx); err != nil {
			t.Fatal(err)
		}
		var state string
		var persist bool
		for range 50 {
			db.QueryRow(ctx, `SELECT state, persist FROM environment WHERE id = $1::uuid`, env).Scan(&state, &persist)
			if state == "stopped" {
				break
			}
			time.Sleep(50 * time.Millisecond)
		}
		if state != "stopped" || persist {
			t.Errorf("%d: state %s, persist %v; want stopped, not saved", code, state, persist)
		}
	}
}

// TestArchiveBudget: the learner is root in the VM and decides how an archive
// attempt ends. Attempts that each fail inside the retry rules share one budget
// of slot time, and each gets only what is left of it.
func TestArchiveBudget(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	env := stoppingEnv(t, db, "archive-budget-test")
	defer func(d time.Duration) { archiveBudget = d }(archiveBudget)
	archiveBudget = 2 * time.Second

	var mu sync.Mutex
	var timeouts []int
	gw := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var q struct{ Timeout int }
		json.NewDecoder(r.Body).Decode(&q)
		mu.Lock()
		timeouts = append(timeouts, q.Timeout)
		mu.Unlock()
		time.Sleep(1200 * time.Millisecond) // the script runs, then fails
		w.WriteHeader(http.StatusBadGateway)
	}))
	defer gw.Close()
	o := New(Config{DB: db, Driver: &recorder{}, GatewayAPI: gw.URL, Paused: func() bool { return true }})
	pass := func() (state string, persist bool) {
		if err := o.release(ctx); err != nil {
			t.Fatal(err)
		}
		for range 100 {
			if _, busy := o.inflight.Load(env); !busy {
				break
			}
			time.Sleep(50 * time.Millisecond)
		}
		db.QueryRow(ctx, `SELECT state, persist FROM environment WHERE id = $1::uuid`, env).Scan(&state, &persist)
		return
	}
	if state, _ := pass(); state != "stopping" {
		t.Fatalf("first failure with budget left: %s; want stopping, to try again", state)
	}
	if state, persist := pass(); state != "stopped" || persist {
		t.Fatalf("budget used up: %s, persist %v; want stopped, not saved", state, persist)
	}
	if fmt.Sprint(timeouts) != "[2 1]" {
		t.Fatalf("asked for timeouts %v; want [2 1]: the whole budget, then what is left", timeouts)
	}
	if _, kept := o.slotUsed.Load(env); kept {
		t.Fatal("the budget of a finished stop is still kept")
	}
}

// TestGatewayRetry: a gateway rollout or an agent reconnect (no answer, 503) is
// waited out; a call that ran and failed (502) is not repeated.
func TestGatewayRetry(t *testing.T) {
	defer func(d time.Duration) { retryWait = d }(retryWait)
	retryWait = time.Millisecond
	var calls, fail atomic.Int32
	var status atomic.Int32
	gw := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if calls.Add(1) <= fail.Load() {
			w.WriteHeader(int(status.Load()))
		}
	}))
	defer gw.Close()
	o := New(Config{GatewayAPI: gw.URL})
	for _, c := range []struct {
		status, fail, calls int32
		ok                  bool
	}{
		{http.StatusServiceUnavailable, 2, 3, true},
		{http.StatusServiceUnavailable, 99, 6, false}, // gives up after about a minute
		{http.StatusBadGateway, 99, 1, false},
	} {
		calls.Store(0)
		fail.Store(c.fail)
		status.Store(c.status)
		_, err := o.gatewayRetry(context.Background(), "/internal/restore", nil, false)
		if (err == nil) != c.ok || calls.Load() != c.calls {
			t.Errorf("%d x%d: %d calls, err %v; want %d calls, ok %v", c.status, c.fail, calls.Load(), err, c.calls, c.ok)
		}
	}

	// A connection cut after the request went out (gateway rollout): the script may
	// run on in the VM. Only a rerun-safe call goes again.
	cut := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		c, _, _ := w.(http.Hijacker).Hijack()
		c.Close()
	}))
	defer cut.Close()
	o = New(Config{GatewayAPI: cut.URL})
	for _, rerun := range []bool{false, true} {
		calls.Store(0)
		o.gatewayRetry(context.Background(), "/internal/restore", nil, rerun)
		if want := map[bool]int32{false: 1, true: 6}[rerun]; calls.Load() != want {
			t.Errorf("cut, rerun %v: %d calls, want %d", rerun, calls.Load(), want)
		}
	}

	// No gateway to reach: nothing ran, so even a restore goes again.
	var dials atomic.Int32
	o.http = &http.Client{Transport: &http.Transport{DialContext: func(context.Context, string, string) (net.Conn, error) {
		dials.Add(1)
		return nil, &net.OpError{Op: "dial", Net: "tcp", Err: errors.New("connection refused")}
	}}}
	o.gatewayRetry(context.Background(), "/internal/restore", nil, false)
	if dials.Load() != 6 {
		t.Errorf("unreachable: %d dials, want 6", dials.Load())
	}
}
