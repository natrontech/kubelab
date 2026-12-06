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

// TestRecycleSeesTheNextPaidHour: recycle decides on the paid hour as it is
// after the archive, not as release read it before.
func TestRecycleSeesTheNextPaidHour(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	for _, c := range []struct {
		name, paid string
		rebuilt    int
	}{
		// The pool paid the next hour while the archive ran: 50 paid minutes left, keep it.
		{"next hour started", "50 minutes", 1},
		// Extended a minute before the boundary: that hour has not started, so it costs nothing yet.
		{"next hour not started", "61 minutes", 0},
	} {
		t.Run(c.name, func(t *testing.T) {
			env := stoppingEnv(t, db, "recycle-test")
			var vm string
			if err := db.QueryRow(ctx, `UPDATE vm SET paid_until = now() + $2::interval
				WHERE id = (SELECT vm_id FROM environment WHERE id = $1::uuid) RETURNING id::text`, env, c.paid).Scan(&vm); err != nil {
				t.Fatal(err)
			}
			d := &recorder{}
			o := New(Config{DB: db, Driver: d})
			// What release read before the archive: the old hour, ended by now.
			e := envVM{env: env, user: "recycle-test", size: "archive-test", vm: vm, vmState: "ready", providerID: "p1",
				paid: time.Now().Add(-time.Minute)}
			if err := o.recycle(ctx, e); err != nil {
				t.Fatal(err)
			}
			if d.rebuilt != c.rebuilt || d.rebuilt+d.deleted != 1 {
				t.Fatalf("rebuilt %d, deleted %d: want rebuilt %d", d.rebuilt, d.deleted, c.rebuilt)
			}
		})
	}
}
