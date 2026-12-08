package orchestrator

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// TestActivateEndsAStartPastItsDeadline: a saved lab whose restore and cluster wait
// outlast activation must stop, not stay provisioning. Left provisioning, every
// tick restored again until the 20-minute expiry.
func TestActivateEndsAStartPastItsDeadline(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	defer func(d time.Duration) { activateTimeout = d }(activateTimeout)
	activateTimeout = 300 * time.Millisecond
	const u = "activate-test-slow"
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ($1, 'Activate test', $1 || '@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`, u); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, u)
	var vm, env string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, paid_until)
		VALUES ('docker', 'activate-test', 'ready', 'x', now() + interval '1 hour') RETURNING id::text`).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id = $1::uuid`, vm)
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, persist, idle_minutes, state, vm_id, expires_at, last_activity_at)
		VALUES ($1, 'activate-test', true, 30, 'provisioning', $2::uuid, now() + interval '1 hour', now()) RETURNING id::text`, u, vm).Scan(&env); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM environment WHERE user_id = $1`, u)
	defer db.Exec(ctx, `DELETE FROM vm_assignment WHERE user_id = $1`, u)
	db.Exec(ctx, `UPDATE vm SET env_id = $2::uuid WHERE id = $1::uuid`, vm, env)

	// The restore runs until the caller gives up.
	gw := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.Copy(io.Discard, r.Body) // the server notices a gone client only after the body
		<-r.Context().Done()
	}))
	defer gw.Close()
	if err := New(Config{DB: db, Driver: &recorder{}, GatewayAPI: gw.URL}).activate(ctx); err != nil {
		t.Fatal(err)
	}
	var state, reason string
	var persist bool
	for range 40 {
		db.QueryRow(ctx, `SELECT state, coalesce(error,''), persist FROM environment WHERE id = $1::uuid`, env).Scan(&state, &reason, &persist)
		if state != "provisioning" {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	// persist false: a cut restore may leave a fresh cluster, never archive it over the save.
	if state != "stopping" || reason != "did not start in time" || persist {
		t.Errorf("state %s, error %q, persist %v; want stopping, did not start in time, not saved", state, reason, persist)
	}
}
