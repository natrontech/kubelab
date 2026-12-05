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
