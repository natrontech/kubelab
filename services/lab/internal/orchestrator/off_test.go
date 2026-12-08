package orchestrator

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/driver"
)

type offList struct {
	driver.Driver
	servers []driver.Server
	calls   int
}

func (d *offList) Name() string { return "docker" }
func (d *offList) List(context.Context) ([]driver.Server, error) {
	d.calls++
	return d.servers, nil
}
func (d *offList) Delete(context.Context, string) error { return nil }

// readyLab is a running lab of user u on a VM with provider id pid, last seen
// that long ago.
func readyLab(t *testing.T, db *pgxpool.Pool, u, pid, seen string) (env string) {
	ctx := context.Background()
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ($1, 'Off test', $1 || '@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`, u); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, u) })
	var vm string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until, provider_id, last_seen_at)
		VALUES ('docker', 'off-test', 'ready', 'x', now() + interval '1 hour', $1, now() - $2::interval) RETURNING id::text`, pid, seen).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM vm WHERE id = $1::uuid`, vm) })
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, state, vm_id, ready_at, expires_at, last_activity_at)
		VALUES ($1, 'off-test', true, 30, 'ready', $2::uuid, now() - interval '10 minutes', now() + interval '1 hour', now() - interval '5 minutes')
		RETURNING id::text`, u, vm).Scan(&env); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM environment WHERE user_id = $1`, u) })
	db.Exec(ctx, `UPDATE vm SET env_id = $2::uuid WHERE id = $1::uuid`, vm, env)
	return env
}

// TestOffStopsAPoweredOffLab: a learner who shuts the VM down gets the stopped
// screen within a tick or two, not after three minutes of silence. A VM that is
// only silent (a reboot, a network blip) keeps its lab.
func TestOffStopsAPoweredOffLab(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	off := readyLab(t, db, "off-test-off", "off-test-srv-off", "40 seconds")
	rebooting := readyLab(t, db, "off-test-reboot", "off-test-srv-on", "40 seconds")
	d := &offList{servers: []driver.Server{{ID: "off-test-srv-off", Off: true}, {ID: "off-test-srv-on"}}}
	o := New(Config{DB: db, Driver: d})

	if err := o.off(ctx); err != nil {
		t.Fatal(err)
	}
	var state, why string
	var billed float64
	db.QueryRow(ctx, `SELECT state, coalesce(error, ''), extract(epoch FROM now() - stopped_at)::float8
		FROM environment WHERE id = $1::uuid`, off).Scan(&state, &why, &billed)
	if state != "stopping" || why != "vm off" {
		t.Errorf("powered off: %s %q, want stopping \"vm off\"", state, why)
	}
	// Billing ends at the last sign of life: the ping 40 s ago, not now.
	if billed < 35 {
		t.Errorf("stopped_at %.0f s ago, want the last ping 40 s ago", billed)
	}
	db.QueryRow(ctx, `SELECT state FROM environment WHERE id = $1::uuid`, rebooting).Scan(&state)
	if state != "ready" {
		t.Errorf("silent but running: %s, want ready", state)
	}
	// The next tick does not ask the provider again before offEvery.
	if err := o.off(ctx); err != nil {
		t.Fatal(err)
	}
	if d.calls != 1 {
		t.Errorf("%d provider lists, want 1 per offEvery", d.calls)
	}
}

// TestOffAsksOnlyForSilentLabs: with every agent answering, off costs no provider call.
func TestOffAsksOnlyForSilentLabs(t *testing.T) {
	db := testDB(t)
	readyLab(t, db, "off-test-fine", "off-test-srv-fine", "5 seconds")
	d := &offList{}
	if err := New(Config{DB: db, Driver: d}).off(context.Background()); err != nil {
		t.Fatal(err)
	}
	if d.calls != 0 {
		t.Errorf("%d provider lists, want none", d.calls)
	}
}

// TestArchiveGivesUpOnAPoweredOffVM: the provider reported the VM off, so the
// agent cannot answer: one try, then the lab stops without a save. Any other 503
// (a gateway restart, agents still reconnecting) keeps its 3 minutes of retries.
func TestArchiveGivesUpOnAPoweredOffVM(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	off := stoppingEnv(t, db, "archive-off-test")
	lost := stoppingEnv(t, db, "archive-lost-test")
	db.Exec(ctx, `UPDATE environment SET error = 'vm off' WHERE id = $1::uuid`, off)
	db.Exec(ctx, `UPDATE environment SET error = 'vm lost' WHERE id = $1::uuid`, lost)
	// Silent for 2 minutes while another agent proves the gateway up: still no proof
	// the VM is gone, its agent may be in a reconnect backoff.
	db.Exec(ctx, `UPDATE vm SET last_seen_at = now() - interval '2 minutes' WHERE env_id IN ($1::uuid, $2::uuid)`, off, lost)
	var alive string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until, last_seen_at)
		VALUES ('docker', 'archive-test', 'ready', 'x', now() + interval '1 hour', now()) RETURNING id::text`).Scan(&alive); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id = $1::uuid`, alive)
	defer func(d time.Duration) { upHold = d }(upHold)
	upHold = 0

	gw := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "environment agent is offline", http.StatusServiceUnavailable)
	}))
	defer gw.Close()
	o := New(Config{DB: db, Driver: &recorder{}, GatewayAPI: gw.URL, Paused: func() bool { return true }})
	if err := o.release(ctx); err != nil {
		t.Fatal(err)
	}
	var state string
	var persist bool
	for range 50 {
		db.QueryRow(ctx, `SELECT state, persist FROM environment WHERE id = $1::uuid`, off).Scan(&state, &persist)
		if state == "stopped" {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if state != "stopped" || persist {
		t.Errorf("vm off: state %s, persist %v; want stopped, not saved, after one try", state, persist)
	}
	db.QueryRow(ctx, `SELECT state, persist FROM environment WHERE id = $1::uuid`, lost).Scan(&state, &persist)
	if state != "stopping" || !persist {
		t.Errorf("vm lost: state %s, persist %v; want stopping and saved, retrying", state, persist)
	}
}
