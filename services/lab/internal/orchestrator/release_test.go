package orchestrator

import (
	"context"
	"errors"
	"os"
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
	if err := New(Config{DB: db}).release(ctx); err != nil {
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
