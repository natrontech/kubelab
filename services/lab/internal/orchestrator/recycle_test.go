package orchestrator

import (
	"context"
	"testing"
	"time"

	"github.com/natrontech/kubelab/services/lab/internal/driver"
)

type recorder struct {
	driver.Driver
	rebuilt, deleted int
}

func (d *recorder) Name() string { return "docker" }
func (d *recorder) Rebuild(context.Context, string, driver.Boot) (string, error) {
	d.rebuilt++
	return "p1", nil
}
func (d *recorder) Delete(context.Context, string) error { d.deleted++; return nil }

// TestRecycleSeesTheNextPaidHour: the pool paid the VM's next hour while the
// archive ran. The VM goes back to the pool instead of being deleted.
func TestRecycleSeesTheNextPaidHour(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	env := stoppingEnv(t, db, "recycle-test")
	var vm string
	if err := db.QueryRow(ctx, `SELECT vm_id::text FROM environment WHERE id = $1::uuid`, env).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	d := &recorder{}
	o := New(Config{DB: db, Driver: d})
	// Read before the archive: the old hour, ended by now.
	e := envVM{env: env, user: "recycle-test", size: "archive-test", vm: vm, vmState: "ready", providerID: "p1",
		paid: time.Now().Add(-time.Minute)}
	if err := o.recycle(ctx, e); err != nil {
		t.Fatal(err)
	}
	if d.rebuilt != 1 || d.deleted != 0 {
		t.Fatalf("rebuilt %d, deleted %d: want the VM with 59 paid minutes rebuilt, not deleted", d.rebuilt, d.deleted)
	}
}
