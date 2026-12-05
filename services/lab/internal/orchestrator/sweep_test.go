package orchestrator

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/driver"
)

type listOnly struct {
	driver.Driver
	deleted []string
}

func (d *listOnly) List(context.Context) ([]driver.Server, error) {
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
		_, target, err := New(Config{DB: db, MinPool: mp, Boot: time.Minute}).poolState(ctx, size)
		if err != nil || (target > 0) != want {
			t.Fatalf("listed in LAB_MIN_POOL %v: target %d, %v; want warm %v", minPool, target, err, want)
		}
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
	if n := New(Config{DB: db, Driver: d}).Sweep(ctx); n != 0 || len(d.deleted) != 0 {
		t.Fatalf("swept %d, deleted %v; want nothing deleted", n, d.deleted)
	}
}
