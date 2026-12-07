package orchestrator

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

// TestQuarantine: a quarantined lab is archived as evidence, never into the
// learner's saved lab; its VM is kept without its agent instead of rebuilt, and
// deleted once its time is up.
func TestQuarantine(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	env := stoppingEnv(t, db, "quarantine-test")
	var vm string
	if err := db.QueryRow(ctx, `UPDATE vm SET provider_id = 'q-1', agent_key_hash = 'k', quarantine_until = now() + interval '1 hour'
		WHERE id = (SELECT vm_id FROM environment WHERE id = $1::uuid) RETURNING id::text`, env).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	var mu sync.Mutex
	var keys []string
	gw := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var b struct{ Key string }
		json.NewDecoder(r.Body).Decode(&b)
		mu.Lock()
		keys = append(keys, r.URL.Path+" "+b.Key)
		mu.Unlock()
	}))
	defer gw.Close()
	d := &recorder{}
	// Not paused, pool empty: without the quarantine this VM would be rebuilt.
	o := New(Config{DB: db, Driver: d, GatewayAPI: gw.URL})
	if err := o.release(ctx); err != nil {
		t.Fatal(err)
	}
	var state string
	for range 50 {
		db.QueryRow(ctx, `SELECT state FROM environment WHERE id = $1::uuid`, env).Scan(&state)
		if _, busy := o.inflight.Load(env); state == "stopped" && !busy {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if state != "stopped" {
		t.Fatalf("environment %s, want stopped", state)
	}
	mu.Lock()
	if want := "/internal/archive evidence/" + vm + ".tar.gz"; len(keys) != 1 || keys[0] != want {
		t.Errorf("gateway calls %q, want only %q", keys, want)
	}
	mu.Unlock()
	var vmState string
	var key *string
	db.QueryRow(ctx, `SELECT state, agent_key_hash FROM vm WHERE id = $1::uuid`, vm).Scan(&vmState, &key)
	if vmState != "quarantined" || key != nil || d.rebuilt+d.deleted != 0 {
		t.Errorf("VM %s, agent key %v, rebuilt %d, deleted %d; want quarantined, no key, untouched", vmState, key, d.rebuilt, d.deleted)
	}

	if err := o.endQuarantine(ctx); err != nil {
		t.Fatal(err)
	}
	if d.deleted != 0 {
		t.Fatal("deleted before the quarantine ended")
	}
	db.Exec(ctx, `UPDATE vm SET quarantine_until = now() - interval '1 second' WHERE id = $1::uuid`, vm)
	if err := o.endQuarantine(ctx); err != nil {
		t.Fatal(err)
	}
	db.QueryRow(ctx, `SELECT state FROM vm WHERE id = $1::uuid`, vm).Scan(&vmState)
	if vmState != "deleted" || d.deleted != 1 {
		t.Errorf("after the quarantine: VM %s, %d deletes; want deleted once", vmState, d.deleted)
	}
}

// TestLateQuarantine: an admin quarantines the VM after release read it. The
// rebuild must not wipe it: recycle marks it quarantined instead.
func TestLateQuarantine(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	env := stoppingEnv(t, db, "late-quarantine-test")
	d := &recorder{}
	o := New(Config{DB: db, Driver: d})
	list, err := o.envs(ctx, `e.id = '`+env+`'`)
	if err != nil || len(list) != 1 || list[0].quarantine {
		t.Fatalf("envs %v, %v", list, err)
	}
	db.Exec(ctx, `UPDATE vm SET quarantine_until = now() + interval '1 hour', agent_key_hash = 'k' WHERE env_id = $1::uuid`, env)
	if err := o.recycle(ctx, list[0]); err != nil {
		t.Fatal(err)
	}
	var state string
	var key *string
	db.QueryRow(ctx, `SELECT state, agent_key_hash FROM vm WHERE env_id = $1::uuid`, env).Scan(&state, &key)
	if state != "quarantined" || key != nil || d.rebuilt+d.deleted != 0 {
		t.Errorf("VM %s, agent key %v, rebuilt %d, deleted %d; want quarantined, no key, untouched", state, key, d.rebuilt, d.deleted)
	}
}
