package orchestrator

import (
	"context"
	"encoding/json"
	"time"
)

// status is the orchestrator's part of /admin/system. The orchestrator serves
// no API, so it writes this to the setting row 'orchestrator_status' once a
// minute; the row's updated_at is its heartbeat. Counts and sizes only.
type status struct {
	FirewallOK bool           `json:"firewallOk"`
	Paused     bool           `json:"paused"`
	Targets    map[string]int `json:"targets"` // size -> idle VMs the pool aims for
	Sweep      *sweepStat     `json:"sweep"`   // nil until the first sweep
}

// sweepStat compares provider servers with VM rows, as of the last sweep.
type sweepStat struct {
	At         time.Time `json:"at"`
	ListFailed bool      `json:"listFailed"`
	Servers    int       `json:"servers"` // servers with this installation's label
	Orphans    int       `json:"orphans"` // of those, without a live row
	Deleted    int       `json:"deleted"` // orphans the sweep deleted
	Missing    int       `json:"missing"` // rows that should have a server and have none
	Partial    bool      `json:"partial"` // a database lookup failed: the counts are incomplete
}

func (o *O) status(ctx context.Context) (status, error) {
	s := status{FirewallOK: o.firewallOK(), Paused: o.cfg.Paused(), Targets: map[string]int{}, Sweep: o.swept}
	sizes, err := o.poolSizes(ctx)
	for size := range sizes {
		if err != nil {
			break
		}
		_, s.Targets[size], err = o.poolState(ctx, size)
	}
	return s, err
}

func (o *O) report(ctx context.Context) error {
	s, err := o.status(ctx)
	if err != nil {
		return err
	}
	b, _ := json.Marshal(s)
	_, err = o.cfg.DB.Exec(ctx, `INSERT INTO setting (key, value, updated_by, updated_at)
		VALUES ('orchestrator_status', $1, 'orchestrator', now())
		ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`, string(b))
	return err
}
