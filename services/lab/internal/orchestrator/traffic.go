package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/natrontech/kubelab/services/lab/internal/meter"
)

// trafficEvery is how often the orchestrator reads the meter.
const trafficEvery = time.Minute

// traffic copies each running lab's counts from the egress meter into
// vm.traffic (ADR 0021), once a minute. Counts since the lab started only:
// the previous learner on the same /64 does not show up. Refused names stay
// in the meter unless a rule flags the lab: then they are the flag's evidence.
func (o *O) traffic(ctx context.Context) error {
	if o.cfg.MeterURL == "" || o.cfg.MeterToken == "" || time.Since(o.trafficAt) < trafficEvery {
		return nil
	}
	o.trafficAt = time.Now()
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second) // Tick waits for this step
	defer cancel()
	rows, err := o.cfg.DB.Query(ctx, `SELECT v.id::text, e.id::text, e.user_id, v.ip, coalesce(a.started_at, e.requested_at)
		FROM environment e JOIN vm v ON v.id = e.vm_id AND v.env_id = e.id
		LEFT JOIN vm_assignment a ON a.environment_id = e.id AND a.ended_at IS NULL
		WHERE e.state IN ('provisioning','ready','stopping') AND v.ip IS NOT NULL`)
	if err != nil {
		return err
	}
	labs, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (l lab, err error) {
		return l, r.Scan(&l.vm, &l.env, &l.user, &l.ip, &l.since)
	})
	if err != nil {
		return err
	}
	for _, l := range labs {
		c, err := o.meter(ctx, l.ip, l.since, false)
		if err != nil {
			return err // the meter is away: next minute
		}
		c.Denied, c.Refused = nil, nil // evidence only on a flag, never for every VM
		t, _ := json.Marshal(struct {
			meter.Counts
			At  int64  `json:"at"`
			Env string `json:"env"`
		}{c, time.Now().UnixMilli(), l.env})
		if _, err := o.cfg.DB.Exec(ctx, `UPDATE vm SET traffic = $2 WHERE id = $1::uuid`, l.vm, t); err != nil {
			return err
		}
		if err := o.flag(ctx, l, c); err != nil {
			slog.Error("flag not recorded", "env", l.env, "err", err) // the other labs go on
		}
	}
	return nil
}

type lab struct {
	vm, env, user, ip string
	since             time.Time
}

// A rule flags a lab whose count reaches min (ADR 0021). Rules only flag:
// suspending or quarantining stays an admin's decision. names picks the
// rule's evidence; nil: counts only.
type rule struct {
	name, severity string
	min            int64
	n              func(meter.Counts) int64
	say            func(meter.Counts) string
	names          func(meter.Counts) []string
}

var rules = []rule{
	{"internal_target", "high", 1, func(c meter.Counts) int64 { return int64(c.Internal) },
		func(c meter.Counts) string {
			return fmt.Sprintf("%d proxy requests to an IP address or internal name", c.Internal)
		}, denied},
	{"proxy_denied", "medium", 5, func(c meter.Counts) int64 { return int64(c.ProxyDenied) },
		func(c meter.Counts) string {
			return fmt.Sprintf("%d proxy requests to names not on the allowlist", c.ProxyDenied)
		}, denied},
	// 50 distinct names weigh as much as 300 lookups.
	{"dns_refused", "low", 300, func(c meter.Counts) int64 { return int64(max(c.DNSRefused, 6*c.RefusedNames)) },
		func(c meter.Counts) string {
			return fmt.Sprintf("%d refused lookups of %d or more names", c.DNSRefused, c.RefusedNames)
		}, func(c meter.Counts) []string { return c.Refused }},
	{"bytes_out", "medium", 500e6, func(c meter.Counts) int64 { return int64(c.Out) },
		func(c meter.Counts) string { return fmt.Sprintf("%d MB sent through the proxy", c.Out/1e6) }, nil},
	{"destinations", "low", 40, func(c meter.Counts) int64 { return int64(c.Destinations) },
		func(c meter.Counts) string {
			return fmt.Sprintf("%d or more distinct allowlisted names", c.Destinations)
		}, nil},
}

func denied(c meter.Counts) []string { return c.Denied }

// flag raises or refreshes one flag per lab and rule. Evidence names merge:
// the first ones stay, so a learner cannot push them out with harmless
// lookups. A dismissed flag keeps its count from then and opens again at ten
// times that. Flags are kept 90 days, a dismissed one 30 (Sweep).
func (o *O) flag(ctx context.Context, l lab, c meter.Counts) error {
	var ev *meter.Counts
	for _, r := range rules {
		n := r.n(c)
		if n < r.min {
			continue
		}
		var names []string
		if r.names != nil {
			if ev == nil {
				e, err := o.meter(ctx, l.ip, l.since, true)
				if err != nil {
					slog.Error("flag without names", "env", l.env, "err", err)
				}
				ev = &e
			}
			for _, s := range r.names(*ev) {
				names = append(names, printable(s, 100))
			}
		}
		if _, err := o.cfg.DB.Exec(ctx, `INSERT INTO lab_flag (user_id, environment_id, vm_id, ip, rule, severity, evidence, names, n)
			VALUES ($1, $2::uuid, $3::uuid, $4, $5, $6, $7, coalesce($8::text[], '{}'), $9)
			ON CONFLICT (environment_id, rule) DO UPDATE SET vm_id = excluded.vm_id, ip = excluded.ip,
				last_seen = now(), evidence = excluded.evidence,
				names = (lab_flag.names || array(SELECT unnest(excluded.names) EXCEPT SELECT unnest(lab_flag.names)))[1:32],
				n = CASE WHEN lab_flag.dismissed_at IS NULL THEN excluded.n ELSE lab_flag.n END,
				dismissed_at = CASE WHEN excluded.n >= 10 * lab_flag.n THEN NULL ELSE lab_flag.dismissed_at END,
				dismissed_by = CASE WHEN excluded.n >= 10 * lab_flag.n THEN NULL ELSE lab_flag.dismissed_by END`,
			l.user, l.env, l.vm, l.ip, r.name, r.severity, r.say(c)+" in the last 15 minutes.", names, n); err != nil {
			return err
		}
	}
	return nil
}

// meter asks the egress meter for one VM's counts since a time.
func (o *O) meter(ctx context.Context, prefix string, since time.Time, names bool) (meter.Counts, error) {
	var c meter.Counts
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	q := url.Values{"prefix": {prefix}, "since": {strconv.FormatInt(since.Unix(), 10)}}
	if names {
		q.Set("names", "1")
	}
	req, _ := http.NewRequestWithContext(ctx, "GET", o.cfg.MeterURL+"/vm?"+q.Encode(), nil)
	req.Header.Set("Authorization", "Bearer "+o.cfg.MeterToken)
	res, err := o.http.Do(req)
	if err != nil {
		return c, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return c, fmt.Errorf("meter: %d", res.StatusCode)
	}
	return c, json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(&c)
}

// printable keeps printable ASCII, at most max bytes: names come from learner
// VMs, and Postgres refuses NUL and invalid UTF-8 in text.
func printable(s string, max int) string {
	b := []byte(s[:min(len(s), max)])
	for i, c := range b {
		if c < 0x20 || c > 0x7e {
			b[i] = '?'
		}
	}
	return string(b)
}
