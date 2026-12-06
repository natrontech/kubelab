package orchestrator

import (
	"context"
	"testing"
	"time"
)

func testUser(t *testing.T, id string) {
	t.Helper()
	db := testDB(t)
	ctx := context.Background()
	if _, err := db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ($1, 'Requeue test', $1 || '@test.kubelab.ch', true, now(), now()) ON CONFLICT DO NOTHING`, id); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		db.Exec(ctx, `DELETE FROM environment WHERE user_id = $1`, id)
		db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, id)
	})
}

func testVM(t *testing.T, state, env string, age time.Duration) string {
	t.Helper()
	db := testDB(t)
	ctx := context.Background()
	var id string
	// No provider id: reap's delete touches only the row.
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, env_id, boot_key_hash, paid_until, updated_at)
		VALUES ('docker', 'requeue-test', $1, nullif($2,'')::uuid, 'x', now() + interval '1 hour', now() - $3::interval)
		RETURNING id::text`, state, env, age.String()).Scan(&id); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM vm WHERE id = $1::uuid`, id) })
	return id
}

// TestReapLeavesAMovedEnvironment: a delete retried after the environment moved
// to another VM must not send it back to the queue. Its new VM would keep it
// for ever, billed every hour.
func TestReapLeavesAMovedEnvironment(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	testUser(t, "requeue-test-moved")
	var env string
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, state, expires_at)
		VALUES ('requeue-test-moved', 'requeue-test', 'provisioning', now() + interval '1 hour') RETURNING id::text`).Scan(&env); err != nil {
		t.Fatal(err)
	}
	old := testVM(t, "deleting", env, 3*time.Minute)
	now := testVM(t, "booting", env, 0)
	db.Exec(ctx, `UPDATE environment SET vm_id = $2::uuid WHERE id = $1::uuid`, env, now)

	if err := New(Config{DB: db, Driver: &recorder{}}).reap(ctx); err != nil {
		t.Fatal(err)
	}
	var state, vm string
	db.QueryRow(ctx, `SELECT state, coalesce(vm_id::text,'') FROM environment WHERE id = $1::uuid`, env).Scan(&state, &vm)
	if state != "provisioning" || vm != now {
		t.Errorf("environment is %q on %q, want provisioning on its new VM", state, vm)
	}
	var oldState string
	db.QueryRow(ctx, `SELECT state FROM vm WHERE id = $1::uuid`, old).Scan(&oldState)
	if oldState != "deleted" {
		t.Errorf("old VM is %q, want deleted", oldState)
	}
}

// TestRequeueKeepsTheRequestAlive: a learner whose cold boot hung gets a new VM,
// not 'no capacity' from expire, and keeps the session length.
func TestRequeueKeepsTheRequestAlive(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	testUser(t, "requeue-test-hung")
	var env string
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, state, requested_at, expires_at)
		VALUES ('requeue-test-hung', 'requeue-test', 'provisioning', now() - interval '16 minutes', now() + interval '44 minutes')
		RETURNING id::text`).Scan(&env); err != nil {
		t.Fatal(err)
	}
	vm := testVM(t, "booting", env, 16*time.Minute)
	db.Exec(ctx, `UPDATE environment SET vm_id = $2::uuid WHERE id = $1::uuid`, env, vm)

	o := New(Config{DB: db, Driver: &recorder{}})
	if err := o.reap(ctx); err != nil {
		t.Fatal(err)
	}
	if err := o.expire(ctx); err != nil {
		t.Fatal(err)
	}
	var state string
	var session float64
	db.QueryRow(ctx, `SELECT state, extract(epoch FROM expires_at - requested_at) FROM environment WHERE id = $1::uuid`, env).Scan(&state, &session)
	if state != "requested" {
		t.Errorf("environment is %q, want requested again", state)
	}
	if session != 3600 {
		t.Errorf("session is %v s, want 3600", session)
	}
}

// TestRequeueGivesUp: while boots keep hanging, a request fails after two new
// VMs instead of costing a paid hour every 15 minutes for ever.
func TestRequeueGivesUp(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	testUser(t, "requeue-test-loop")
	var env string
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, state, requeues, expires_at)
		VALUES ('requeue-test-loop', 'requeue-test', 'provisioning', 2, now() + interval '1 hour') RETURNING id::text`).Scan(&env); err != nil {
		t.Fatal(err)
	}
	vm := testVM(t, "booting", env, 16*time.Minute)
	db.Exec(ctx, `UPDATE environment SET vm_id = $2::uuid WHERE id = $1::uuid`, env, vm)
	if err := New(Config{DB: db, Driver: &recorder{}}).reap(ctx); err != nil {
		t.Fatal(err)
	}
	var state, reason string
	db.QueryRow(ctx, `SELECT state, coalesce(error,'') FROM environment WHERE id = $1::uuid`, env).Scan(&state, &reason)
	if state != "failed" || reason != "no capacity" {
		t.Errorf("environment is %q (%q), want failed with no capacity", state, reason)
	}
}

// TestStillSeesAFinishedRun: a goroutine started from a stale list must not act.
func TestStillSeesAFinishedRun(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	testUser(t, "requeue-test-still")
	var env string
	if err := db.QueryRow(ctx, `INSERT INTO environment (user_id, size, state, expires_at)
		VALUES ('requeue-test-still', 'requeue-test', 'provisioning', now() + interval '1 hour') RETURNING id::text`).Scan(&env); err != nil {
		t.Fatal(err)
	}
	vm := testVM(t, "ready", env, 0)
	db.Exec(ctx, `UPDATE environment SET vm_id = $2::uuid WHERE id = $1::uuid`, env, vm)
	o := New(Config{DB: db})
	list, err := o.envs(ctx, `e.user_id = 'requeue-test-still'`)
	if err != nil || len(list) != 1 {
		t.Fatalf("envs = %v, %v", list, err)
	}
	if !o.still(ctx, list[0], "provisioning") {
		t.Fatal("a current snapshot should count")
	}
	db.Exec(ctx, `UPDATE environment SET state = 'ready' WHERE id = $1::uuid`, env)
	if o.still(ctx, list[0], "provisioning") {
		t.Error("a snapshot from before the lab got ready still counts")
	}
}

// TestReservationOwesOnlyUnheldVMs: workshop learners who hold a reserved VM do
// not make the pool create another one for them.
func TestReservationOwesOnlyUnheldVMs(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	testUser(t, "requeue-test-trainer")
	var ws string
	if err := db.QueryRow(ctx, `INSERT INTO workshop (owner_id, title, code, course_id, seats, starts_at, ends_at)
		VALUES ('requeue-test-trainer', 'Reservation test', 'RESV-' || gen_random_uuid(), 'kubernetes-basics', 3, now(), now() + interval '2 hours')
		RETURNING id::text`).Scan(&ws); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM workshop WHERE id = $1::uuid`, ws) })
	if _, err := db.Exec(ctx, `INSERT INTO pool_reservation (workshop_id, size, count, starts_at, ends_at)
		VALUES ($1::uuid, 'requeue-test', 3, now(), now() + interval '2 hours')`, ws); err != nil {
		t.Fatal(err)
	}
	for _, u := range []string{"requeue-test-a", "requeue-test-b"} {
		testUser(t, u)
		if _, err := db.Exec(ctx, `INSERT INTO workshop_member (workshop_id, user_id, role) VALUES ($1::uuid, $2, 'learner')`, ws, u); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(ctx, `INSERT INTO environment (user_id, size, state, expires_at)
			VALUES ($1, 'requeue-test', 'ready', now() + interval '1 hour')`, u); err != nil {
			t.Fatal(err)
		}
	}
	_, target, err := New(Config{DB: db}).poolState(ctx, "requeue-test")
	if err != nil {
		t.Fatal(err)
	}
	if target != 1 {
		t.Errorf("target %d, want 1: two of three reserved VMs are held", target)
	}
}
