package orchestrator

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

// TestExpireSaysWhy: the learner's stopped screen and billing read error and stopped_at.
func TestExpireSaysWhy(t *testing.T) {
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
	cases := map[string]struct{ state, expires, active, updated string }{
		"session limit":         {"ready", "-1 minute", "0 minutes", "0 minutes"},
		"did not start in time": {"provisioning", "1 hour", "0 minutes", "21 minutes"},
		"idle":                  {"ready", "1 hour", "11 minutes", "0 minutes"},
		// A few minutes left: provisioning outlives expires_at and still starts.
		"": {"provisioning", "-1 minute", "0 minutes", "1 minute"},
	}
	for want, c := range cases {
		id := "expire-test-" + c.state + "-" + c.expires + "-" + c.updated
		if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES ($1, 'Expire test', $1 || '@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`, id); err != nil {
			t.Fatal(err)
		}
		defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, id)
		if _, err := db.Exec(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, state, expires_at, last_activity_at, updated_at)
			VALUES ($1, 'expire-test', false, 10, $2, now() + $3::interval, now() - $4::interval, now() - $5::interval)`,
			id, c.state, c.expires, c.active, c.updated); err != nil {
			t.Fatal(err)
		}
		defer db.Exec(ctx, `DELETE FROM environment WHERE user_id = $1`, id)
		defer func(id, want string) {
			var got string
			var stopped bool
			if err := db.QueryRow(ctx, `SELECT coalesce(error, ''), stopped_at IS NOT NULL FROM environment WHERE user_id = $1`, id).Scan(&got, &stopped); err != nil {
				t.Fatal(err)
			}
			if got != want || stopped != (want != "") {
				t.Errorf("%s: error %q, stopped_at set %v; want %q", id, got, stopped, want)
			}
		}(id, want)
	}
	if err := New(Config{DB: db}).expire(ctx); err != nil {
		t.Fatal(err)
	}
}
