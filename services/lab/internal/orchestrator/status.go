package orchestrator

import (
	"context"
	"encoding/json"
	"log/slog"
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
	Refused    int       `json:"refused"` // orphans it left: this database never had a row for them (Sweep's floor)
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
		var p poolNow
		p, err = o.poolState(ctx, size)
		s.Targets[size] = p.target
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

// log writes one pool decision for /admin/system: what the pool did, a fixed
// reason code and the pool's numbers before it. Counts and codes only.
func (o *O) log(ctx context.Context, size, action, reason string, p poolNow) {
	_, err := o.cfg.DB.Exec(ctx, `INSERT INTO pool_log (size, action, reason, idle, busy, target, lambda, reserved, min_pool)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, size, action, reason, p.idle, p.busy, p.target, p.lambda, p.reserved, p.min)
	if err != nil {
		slog.Warn("pool log failed", "size", size, "action", action, "err", err)
	}
}

// sample logs every size's pool for the 24 hour timeline and keeps 30 days.
func (o *O) sample(ctx context.Context) {
	if _, err := o.cfg.DB.Exec(ctx, `DELETE FROM pool_log WHERE at < now() - interval '30 days'`); err != nil {
		slog.Warn("pool log prune failed", "err", err)
	}
	sizes, err := o.poolSizes(ctx)
	if err != nil {
		slog.Warn("pool sample failed", "err", err)
		return
	}
	for size := range sizes {
		if p, err := o.poolState(ctx, size); err == nil {
			o.log(ctx, size, "sample", "", p)
		}
	}
}
