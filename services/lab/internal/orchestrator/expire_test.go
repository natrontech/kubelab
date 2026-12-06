package orchestrator

import (
	"context"
	"os"
	"testing"
	"time"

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

// TestExpireBillsToTheLimit: a stop that comes late (orchestrator down) bills up to
// the limit only. A lab whose VM went silent stops at its last sign of life, the
// agent's ping or terminal input, and only once the gateway has been up a while.
func TestExpireBillsToTheLimit(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	// A VM that speaks proves the gateway up. Its size keeps every pool away from it.
	var alive string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until, last_seen_at)
		VALUES ('docker', 'expire-test', 'ready', 'x', now() + interval '1 hour', now()) RETURNING id::text`).Scan(&alive); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id = $1::uuid`, alive)
	// minutes: how long ago the stop should have happened.
	cases := map[string]struct {
		expires, active, seen string
		want                  string
		minutes               int
	}{
		"session": {"-7 minutes", "0 minutes", "0 minutes", "session limit", 7},
		"idle":    {"1 hour", "15 minutes", "0 minutes", "idle", 5},
		"lost":    {"1 hour", "8 minutes", "5 minutes", "vm lost", 5},
		"typing":  {"1 hour", "1 minute", "5 minutes", "vm lost", 1}, // agent socket cut, terminal open
		"alive":   {"1 hour", "1 minute", "30 seconds", "", 0},
	}
	for name, c := range cases {
		id := "expire-bill-" + name
		if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES ($1, 'Expire test', $1 || '@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`, id); err != nil {
			t.Fatal(err)
		}
		defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, id)
		var vm, env string
		if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until, last_seen_at)
			VALUES ('docker', 'expire-test', 'ready', 'x', now() + interval '1 hour', now() - $1::interval) RETURNING id::text`, c.seen).Scan(&vm); err != nil {
			t.Fatal(err)
		}
		defer db.Exec(ctx, `DELETE FROM vm WHERE id = $1::uuid`, vm)
		if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, state, vm_id, ready_at, expires_at, last_activity_at)
			VALUES ($1, 'expire-test', false, 10, 'ready', $2::uuid, now() - interval '20 minutes', now() + $3::interval, now() - $4::interval)
			RETURNING id::text`, id, vm, c.expires, c.active).Scan(&env); err != nil {
			t.Fatal(err)
		}
		defer db.Exec(ctx, `DELETE FROM environment WHERE id = $1::uuid`, env)
		db.Exec(ctx, `UPDATE vm SET env_id = $2::uuid WHERE id = $1::uuid`, vm, env)
		defer func(name, env, want string, minutes int) {
			var got string
			var ago float64 // -1: not stopped
			if err := db.QueryRow(ctx, `SELECT coalesce(error, ''), coalesce(extract(epoch FROM now() - stopped_at) / 60, -1) FROM environment WHERE id = $1::uuid`,
				env).Scan(&got, &ago); err != nil {
				t.Fatal(err)
			}
			if got != want {
				t.Errorf("%s: error %q, want %q", name, got, want)
			}
			if want != "" && (ago < float64(minutes)-0.5 || ago > float64(minutes)+0.5) {
				t.Errorf("%s: stopped %.1f minutes ago, want %d", name, ago, minutes)
			}
		}(name, env, c.want, c.minutes)
	}
	o := New(Config{DB: db})
	if err := o.expire(ctx); err != nil {
		t.Fatal(err)
	}
	// The gateway just came back: agents may still be reconnecting.
	var lost int
	if err := db.QueryRow(ctx, `SELECT count(*) FROM environment WHERE user_id LIKE 'expire-bill-%' AND error = 'vm lost'`).Scan(&lost); err != nil {
		t.Fatal(err)
	}
	if lost != 0 {
		t.Errorf("%d labs stopped as lost right after the gateway came up", lost)
	}
	// Up a while, but the orchestrator could not check in between (database down).
	o.upSince, o.upChecked = time.Now().Add(-2*upHold), time.Now().Add(-2*upHold)
	if err := o.expire(ctx); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow(ctx, `SELECT count(*) FROM environment WHERE user_id LIKE 'expire-bill-%' AND error = 'vm lost'`).Scan(&lost); err != nil {
		t.Fatal(err)
	}
	if lost != 0 {
		t.Errorf("%d labs stopped as lost right after a gap in the checks", lost)
	}
	o.upSince = time.Now().Add(-upHold)
	if err := o.expire(ctx); err != nil {
		t.Fatal(err)
	}
}
