package orchestrator

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

// TestPausedHandsOutNoWarmVM: the kill switch stops new labs, also those a
// warm VM could serve at once.
func TestPausedHandsOutNoWarmVM(t *testing.T) {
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
	const size = "paused-test"
	if _, err := db.Exec(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until, last_seen_at)
		VALUES ('docker', $1, 'ready', 'x', now() + interval '1 hour', now())`, size); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE size = $1`, size)
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ('paused-test', 'Paused test', 'paused-test@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = 'paused-test'`)
	var env string
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, expires_at)
		VALUES ('paused-test', $1, false, 10, now() + interval '1 hour') RETURNING id::text`, size).Scan(&env); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM environment WHERE id = $1::uuid`, env)

	o := New(Config{DB: db, Paused: func() bool { return true }})
	if err := o.assign(ctx); err != nil {
		t.Fatal(err)
	}
	var state string
	if err := db.QueryRow(ctx, `SELECT state FROM environment WHERE id = $1::uuid`, env).Scan(&state); err != nil {
		t.Fatal(err)
	}
	if state != "requested" {
		t.Fatalf("paused, the request got a warm VM: state %s, want requested", state)
	}
}
