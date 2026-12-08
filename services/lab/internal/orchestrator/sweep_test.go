package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/driver"
)

type listOnly struct {
	driver.Driver
	servers []driver.Server // nil: srv-1, an hour old
	deleted []string
}

func (d *listOnly) List(context.Context) ([]driver.Server, error) {
	if d.servers != nil {
		return d.servers, nil
	}
	return []driver.Server{{ID: "srv-1", Created: time.Now().Add(-time.Hour)}}, nil
}

func (d *listOnly) Delete(_ context.Context, id string) error {
	d.deleted = append(d.deleted, id)
	return nil
}

// TestPoolSeesEverySize: a size without a minimum still reaches the paid-hour
// boundary, or its VMs would run forever.
func TestPoolSeesEverySize(t *testing.T) {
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
	const size = "pool-sizes-test"
	if _, err := db.Exec(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until)
		VALUES ('docker', $1, 'ready', 'x', now() + interval '1 hour')`, size); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE size = $1`, size)
	got, err := New(Config{DB: db, MinPool: map[string]int{"small": 1}}).poolSizes(ctx)
	if err != nil || !got[size] || !got["small"] {
		t.Fatalf("poolSizes = %v, %v; want small and %s", got, err, size)
	}

	// Demand for this size warms it only when LAB_MIN_POOL lists it.
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ('pool-test', 'Pool test', 'pool-test@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = 'pool-test'`)
	if _, err := db.Exec(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, expires_at, state)
		VALUES ('pool-test', $1, false, 10, now() + interval '1 hour', 'stopped')`, size); err != nil {
		t.Fatal(err)
	}
	for minPool, want := range map[bool]bool{false: false, true: true} {
		mp := map[string]int{}
		if minPool {
			mp[size] = 0
		}
		p, err := New(Config{DB: db, MinPool: mp, Boot: time.Minute}).poolState(ctx, size)
		if err != nil || (p.target > 0) != want {
			t.Fatalf("listed in LAB_MIN_POOL %v: target %d, %v; want warm %v", minPool, p.target, err, want)
		}
	}
}

// TestAdminPoolMinimum: an admin's minimum (setting lab_min_pool:<size>) replaces
// LAB_MIN_POOL's, a malformed one is ignored, and the size joins the pool loop.
func TestAdminPoolMinimum(t *testing.T) {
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
	// Minimums of 0 only: a local orchestrator on the same database must not warm this size.
	const size = "pool-minimum-test"
	defer db.Exec(ctx, `DELETE FROM setting WHERE key = 'lab_min_pool:' || $1`, size)
	o := New(Config{DB: db, MinPool: map[string]int{size: 2}, Boot: time.Minute})
	for _, c := range []struct {
		value string
		want  int
	}{{"", 2}, {"0", 0}, {"x", 2}} {
		db.Exec(ctx, `DELETE FROM setting WHERE key = 'lab_min_pool:' || $1`, size)
		if c.value != "" {
			if _, err := db.Exec(ctx, `INSERT INTO setting (key, value) VALUES ('lab_min_pool:' || $1, $2)`, size, c.value); err != nil {
				t.Fatal(err)
			}
		}
		if p, err := o.poolState(ctx, size); err != nil || p.target != c.want {
			t.Fatalf("setting %q: target %d, %v; want %d", c.value, p.target, err, c.want)
		}
	}
	got, err := New(Config{DB: db, MinPool: map[string]int{}}).poolSizes(ctx)
	if err != nil || !got[size] {
		t.Fatalf("poolSizes = %v, %v; want %s from its setting", got, err, size)
	}
}

// TestSweepKeepsServersWhenTheDatabaseIsDown: an unreachable database must not
// make every server look like an orphan.
func TestSweepKeepsServersWhenTheDatabaseIsDown(t *testing.T) {
	ctx := context.Background()
	db, err := pgxpool.New(ctx, "postgres://nobody@127.0.0.1:1/none?connect_timeout=1")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	d := &listOnly{}
	o := New(Config{DB: db, Driver: d})
	if n, err := o.Sweep(ctx); err == nil || n != 0 || len(d.deleted) != 0 {
		t.Fatalf("swept %d, %v, deleted %v; want an error and nothing deleted", n, err, d.deleted)
	}
	// /admin/system must not call these counts complete.
	if !o.swept.Partial {
		t.Error("a sweep stopped by the database is not marked partial")
	}
}

// TestSweepKeepsServersOfAnotherDatabase: on a wrong or empty database every
// learner VM looks like an orphan. The sweep leaves servers this database never
// had a row for, also after the pool on that database made a VM of its own. It
// still deletes the orphans this database knows, and says that it refused.
func TestSweepKeepsServersOfAnotherDatabase(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	const size = "sweep-floor-test"
	defer db.Exec(ctx, `DELETE FROM vm WHERE size = $1`, size)
	row := func(providerID, state string) (id string) {
		t.Helper()
		if err := db.QueryRow(ctx, `INSERT INTO vm (provider, provider_id, size, state, boot_key_hash, paid_until)
			VALUES ('docker', nullif($1, ''), $2, $3, 'x', now() + interval '1 hour') RETURNING id::text`, providerID, size, state).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	old := time.Now().Add(-time.Hour)
	a := driver.Server{ID: "floor-a", VMID: "00000000-0000-4000-8000-00000000000a", Created: old}
	b := driver.Server{ID: "floor-b", VMID: "00000000-0000-4000-8000-00000000000b", Created: old}
	own := driver.Server{ID: "floor-own", Created: old}
	row("floor-own", "ready")
	// Orphans of this database: a create whose answer was lost leaves a deleted row
	// with the id in the server's label, a delete that did not take one with its provider id.
	lost := driver.Server{ID: "floor-lost", VMID: row("", "deleted"), Created: old}
	gone := driver.Server{ID: "floor-gone", Created: old}
	row("floor-gone", "deleted")

	d := &listOnly{servers: []driver.Server{a, b, own, lost, gone}}
	o := New(Config{DB: db, Driver: d})
	n, err := o.Sweep(ctx)
	if err == nil || n != 2 || strings.Join(d.deleted, " ") != "floor-lost floor-gone" {
		t.Fatalf("swept %d, %v, deleted %v; want a refusal and only this database's two orphans deleted", n, err, d.deleted)
	}
	// /admin/system shows the two it left, apart from failed deletes.
	if w := o.swept; w.Orphans != 4 || w.Deleted != 2 || w.Refused != 2 {
		t.Fatalf("sweep = %+v; want 4 orphans, 2 deleted, 2 refused", w)
	}

	// One server without any row still goes.
	d = &listOnly{servers: []driver.Server{a, own}}
	o = New(Config{DB: db, Driver: d})
	if n, err := o.Sweep(ctx); err != nil || n != 1 || strings.Join(d.deleted, " ") != "floor-a" || o.swept.Refused != 0 {
		t.Fatalf("swept %d, %v, deleted %v; want the one unknown server deleted, not the live one", n, err, d.deleted)
	}
}

// TestStatusReportsTheSweep: /admin/system reads pool targets, orphan servers and
// rows without a server from the status the orchestrator writes.
func TestStatusReportsTheSweep(t *testing.T) {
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
	const size = "status-test"
	// A ready row whose server the provider no longer lists.
	if _, err := db.Exec(ctx, `INSERT INTO vm (provider, provider_id, size, state, boot_key_hash, paid_until, created_at)
		VALUES ('docker', 'status-test-gone', $1, 'ready', 'x', now() + interval '1 hour', now() - interval '1 hour')`, size); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE size = $1`, size)
	o := New(Config{DB: db, Driver: &listOnly{}, MinPool: map[string]int{size: 2}})
	if s, err := o.status(ctx); err != nil || s.Sweep != nil {
		t.Fatalf("before the first sweep: %+v, %v; want no sweep", s.Sweep, err)
	}
	o.Sweep(ctx)
	s, err := o.status(ctx)
	if err != nil {
		t.Fatal(err)
	}
	// listOnly lists srv-1, an hour old and without a row: an orphan the sweep deletes.
	if w := s.Sweep; w == nil || w.ListFailed || w.Servers != 1 || w.Orphans != 1 || w.Deleted != 1 || w.Missing < 1 {
		t.Fatalf("sweep = %+v; want 1 server, 1 orphan deleted, at least 1 row missing", w)
	}
	if s.Targets[size] != 2 || !s.FirewallOK || s.Paused {
		t.Fatalf("status = %+v; want target 2, firewall ok, not paused", s)
	}
	// The web app reads these names (apps/web/src/lib/server/system.ts).
	b, _ := json.Marshal(s)
	for _, k := range []string{`"firewallOk":true`, `"paused":false`, `"targets":{`, `"listFailed":false`, `"servers":1`, `"orphans":1`, `"deleted":1`, `"refused":0`, `"missing":`} {
		if !strings.Contains(string(b), k) {
			t.Fatalf("status JSON %s lacks %s", b, k)
		}
	}
}

type creator struct {
	driver.Driver
	created, deleted int
}

func (d *creator) Name() string { return "docker" }
func (d *creator) Create(context.Context, string, driver.Boot) (string, string, error) {
	d.created++
	return fmt.Sprintf("pool-log-%d", d.created), "", nil
}
func (d *creator) Delete(context.Context, string) error { d.deleted++; return nil }

// TestPoolLogsWhy: every pool decision leaves a row with its reason, and a
// refusal is logged once, not every tick.
func TestPoolLogsWhy(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	const size = "pool-log-test"
	defer db.Exec(ctx, `DELETE FROM vm WHERE size = $1`, size)
	defer db.Exec(ctx, `DELETE FROM pool_log WHERE size = $1`, size)
	o := New(Config{DB: db, Driver: &creator{}, MinPool: map[string]int{size: 1}, MaxVMs: 1000})
	if err := o.poolSize(ctx, size); err != nil {
		t.Fatal(err)
	}
	// Two idle VMs reach the end of their paid hour with a target of 1.
	if _, err := db.Exec(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until) VALUES ('docker', $1, 'ready', 'x', now())`, size); err != nil {
		t.Fatal(err)
	}
	db.Exec(ctx, `UPDATE vm SET state = 'ready', last_seen_at = now(), paid_until = now() + interval '1 minute' WHERE size = $1`, size)
	if err := o.poolSize(ctx, size); err != nil {
		t.Fatal(err)
	}
	db.Exec(ctx, `UPDATE vm SET state = 'deleted' WHERE size = $1`, size)
	o.cfg.Paused = func() bool { return true }
	for range 2 {
		if err := o.poolSize(ctx, size); err != nil {
			t.Fatal(err)
		}
	}
	rows, err := db.Query(ctx, `SELECT action || '/' || reason || ' ' || idle || '/' || target FROM pool_log WHERE size = $1 ORDER BY at`, size)
	if err != nil {
		t.Fatal(err)
	}
	got, err := pgx.CollectRows(rows, pgx.RowTo[string])
	want := []string{"target/start 0/1", "create/below_target 0/1", "delete/paid_hour_ending 2/1", "extend/needed 1/1", "refuse/paused 0/1"}
	if err != nil || strings.Join(got, ", ") != strings.Join(want, ", ") {
		t.Fatalf("pool_log = %v, %v; want %v", got, err, want)
	}
}
