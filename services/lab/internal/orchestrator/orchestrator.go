// Package orchestrator reconciles environment rows (written by the web app)
// with VMs on the provider. It is the only component with provider
// credentials. Run exactly one replica.
package orchestrator

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus"

	"github.com/natrontech/kubelab/services/lab/internal/driver"
	"github.com/natrontech/kubelab/services/lab/internal/sched"
	"github.com/natrontech/kubelab/services/lab/internal/token"
)

type Config struct {
	DB            *pgxpool.Pool
	Driver        driver.Driver
	GatewayPublic string // URL agents dial
	GatewayAPI    string // internal URL for archive and restore
	InternalToken string
	MinPool       map[string]int        // idle VMs per size, at least
	MaxVMs        int                   // hard cap across all sizes
	Boot          time.Duration         // expected cold boot time, for the pool target
	Paused        func() bool           // kill switch: no new VMs while true
	MeterURL      string                // the egress meter (ADR 0021); empty: no traffic counts
	MeterToken    string                // its bearer token; empty: no traffic counts
	Metrics       prometheus.Registerer // nil: metrics are kept but never served
	AlertWebhook  string                // Slack incoming webhook; empty: no alerts
	LogsURL       string                // the log store (ADR 0024); empty: no log alerts
}

type O struct {
	cfg        Config
	inflight   sync.Map // env id -> struct{}
	activating sync.Map // env id -> context.CancelFunc, so a stop interrupts activation
	archiveErr sync.Map // env id -> time.Time of its first failed archive
	slotUsed   sync.Map // env id -> time.Duration of archive slot time its stop has used
	http       *http.Client
	fwOK       atomic.Bool          // learner firewall rules confirmed (driver.Guard)
	fwTried    time.Time            // last guard attempt; Run's goroutine only
	silent     map[string]time.Time // warm VM id -> first seen silent; Run's goroutine only
	upSince    time.Time            // since when an agent proves the gateway up; Run's goroutine only
	upChecked  time.Time            // last successful gatewaySteady check; Run's goroutine only
	cooldown   map[string]backoff   // size -> wait after failed creates; Run's goroutine only
	trafficAt  time.Time            // last meter read; Run's goroutine only
	offAt      time.Time            // last look for powered-off VMs; Run's goroutine only
	swept      *sweepStat           // last Sweep's counts, for report; Run's goroutine only
	targets    map[string]poolNow   // size -> pool when its target last changed; Run's goroutine only
	refused    map[string]string    // size -> last logged refusal; Run's goroutine only
	firing     []bool               // alerts index -> red when last posted; Run's goroutine only
	logsDown   int                  // minutes in a row the log store did not answer; Run's goroutine only
	errSamples []errSample          // provider error totals of the last 15 minutes; Run's goroutine only
	m          *meters
}

func New(cfg Config) *O {
	if cfg.MaxVMs == 0 {
		cfg.MaxVMs = 20
	}
	if cfg.Boot == 0 {
		cfg.Boot = time.Minute
	}
	if cfg.Paused == nil {
		cfg.Paused = func() bool { return false }
	}
	if cfg.Metrics == nil {
		cfg.Metrics = prometheus.NewRegistry()
	}
	o := &O{cfg: cfg, http: &http.Client{Timeout: 15 * time.Minute}, silent: map[string]time.Time{}, cooldown: map[string]backoff{},
		targets: map[string]poolNow{}, refused: map[string]string{}, firing: make([]bool, len(alerts))}
	o.m = newMeters(cfg.Metrics, o)
	return o
}

func (o *O) Run(ctx context.Context) error {
	tick := time.NewTicker(2 * time.Second)
	sweep := time.NewTicker(5 * time.Minute)
	status := time.NewTicker(time.Minute)
	defer tick.Stop()
	defer sweep.Stop()
	defer status.Stop()
	report := func() {
		if err := o.report(ctx); err != nil {
			slog.Error("status report failed", "err", err)
		}
	}
	o.guard(ctx)
	o.Sweep(ctx)
	o.sample(ctx)
	report()
	o.alert(ctx)
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-status.C:
			report()
			o.alert(ctx)
		case <-sweep.C:
			o.guard(ctx)
			o.Sweep(ctx)
			o.sample(ctx)
		case <-tick.C:
			if !o.firewallOK() && time.Since(o.fwTried) > 30*time.Second {
				o.guard(ctx)
			}
			if o.sweepAsked(ctx) {
				n, _ := o.Sweep(ctx) // Sweep logs its own errors
				slog.Info("sweep asked by an admin", "swept", n)
			}
			o.Tick(ctx)
		}
	}
}

// guard writes the learner firewall's rules. Until that succeeds, no VM is
// created or rebuilt: without the rules a new VM would have open egress.
// Running VMs keep the rules Hetzner already holds, so the loop goes on.
func (o *O) guard(ctx context.Context) {
	g, ok := o.cfg.Driver.(driver.Guard)
	if !ok {
		return
	}
	c, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	err := g.EnsureFirewall(c)
	o.fwTried = time.Now() // after the call: a stalled one must not cause back-to-back retries
	if err != nil {
		o.m.providerErrors.WithLabelValues("firewall").Inc()
		slog.Error("learner firewall not confirmed, no new VMs", "err", err)
	}
	o.fwOK.Store(err == nil)
}

func (o *O) firewallOK() bool {
	_, guarded := o.cfg.Driver.(driver.Guard)
	return !guarded || o.fwOK.Load()
}

// Tick runs one reconcile pass. Exported for tests.
func (o *O) Tick(ctx context.Context) {
	for _, step := range []struct {
		name string
		fn   func(context.Context) error
	}{
		{"expire", o.expire},
		{"off", o.off},
		{"assign", o.assign},
		{"activate", o.activate},
		{"release", o.release},
		{"pool", o.pool},
		{"reap", o.reap},
		{"quarantine", o.endQuarantine},
		{"traffic", o.traffic},
	} {
		if err := step.fn(ctx); err != nil {
			o.m.reconcileErrors.WithLabelValues(step.name).Inc()
			slog.Error("reconcile step failed", "step", step.name, "err", err)
		}
	}
}

// expire stops environments past their hard limit or idle timeout, and fails
// requests nobody could serve. error says why, for the learner's stopped screen.
// stopped_at is set here: billing ends at the stop, not after the archive.
func (o *O) expire(ctx context.Context) error {
	_, err := o.cfg.DB.Exec(ctx, `
		UPDATE environment SET state = 'stopping', error = 'session limit', stopped_at = least(now(), expires_at), updated_at = now()
		WHERE state = 'ready' AND expires_at < now()`)
	if err != nil {
		return err
	}
	// Provisioning has its own deadline: a few minutes left must not end every start.
	// updated_at is the claim; restore and cluster wait end at activateTimeout.
	_, err = o.cfg.DB.Exec(ctx, `
		UPDATE environment SET state = 'stopping', error = 'did not start in time', stopped_at = now(), updated_at = now()
		WHERE state = 'provisioning' AND updated_at < now() - interval '20 minutes'`)
	if err != nil {
		return err
	}
	_, err = o.cfg.DB.Exec(ctx, `
		UPDATE environment SET state = 'stopping', error = 'idle',
			stopped_at = least(now(), last_activity_at + make_interval(mins => idle_minutes)), updated_at = now()
		WHERE state = 'ready' AND last_activity_at < now() - make_interval(mins => idle_minutes)`)
	if err != nil {
		return err
	}
	// A lab whose VM went silent (host died, agent gone) stops. Silence counts only once
	// the gateway has been up a while: after an outage, every agent needs time to return.
	// Billing ends at the last sign of life. Terminal input counts: a learner who cuts
	// only the agent's socket still types, and a dead host does not.
	steady, err := o.gatewaySteady(ctx)
	if err != nil {
		return err
	}
	if steady {
		_, err = o.cfg.DB.Exec(ctx, `
			UPDATE environment e SET state = 'stopping', error = 'vm lost',
				stopped_at = least(now(), greatest(v.last_seen_at, e.last_activity_at)), updated_at = now()
			FROM vm v WHERE v.id = e.vm_id AND v.env_id = e.id AND e.state = 'ready'
			  AND v.last_seen_at < now() - interval '3 minutes'`)
		if err != nil {
			return err
		}
	}
	// Suspended accounts lose their lab, also when the web app's stop failed.
	_, err = o.cfg.DB.Exec(ctx, `
		UPDATE environment SET state = 'stopping', error = 'account suspended', stopped_at = now(), updated_at = now()
		WHERE state IN ('requested','provisioning','ready') AND user_id IN (SELECT id FROM "user" WHERE banned)`)
	if err != nil {
		return err
	}
	tag, err := o.cfg.DB.Exec(ctx, `
		UPDATE environment SET state = 'failed', error = 'no capacity', updated_at = now()
		WHERE state = 'requested' AND requested_at < now() - interval '10 minutes'`)
	o.m.failures.WithLabelValues("no_capacity").Add(float64(tag.RowsAffected()))
	return err
}

// offEvery spaces the provider lists of off: one call covers every silent VM.
var offEvery = 30 * time.Second

// off stops a lab whose VM is powered off: the learner is root and can shut it
// down. Silence alone takes three minutes (expire); the provider knows at once.
// It asks only while a lab's agent missed a ping, and then once per offEvery.
func (o *O) off(ctx context.Context) error {
	var silent bool
	if err := o.cfg.DB.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM environment e
		JOIN vm v ON v.id = e.vm_id AND v.env_id = e.id
		WHERE e.state IN ('provisioning','ready') AND v.state = 'ready' AND v.last_seen_at < now() - interval '30 seconds')`).Scan(&silent); err != nil {
		return err
	}
	if !silent || time.Since(o.offAt) < offEvery {
		return nil
	}
	o.offAt = time.Now()
	servers, err := o.cfg.Driver.List(ctx)
	if err != nil {
		o.m.providerErrors.WithLabelValues("list").Inc()
		return err
	}
	var down []string
	for _, s := range servers {
		if s.Off {
			down = append(down, s.ID)
		}
	}
	if len(down) == 0 {
		return nil
	}
	// Billing ends at the last sign of life, as for a lost VM.
	tag, err := o.cfg.DB.Exec(ctx, `UPDATE environment e SET state = 'stopping', error = 'vm off',
			stopped_at = least(now(), greatest(v.last_seen_at, e.last_activity_at)), updated_at = now()
		FROM vm v WHERE v.id = e.vm_id AND v.env_id = e.id AND e.state IN ('provisioning','ready')
		  AND v.state = 'ready' AND v.provider_id = ANY($1)`, down)
	if n := tag.RowsAffected(); n > 0 {
		slog.Info("labs of powered-off VMs stopped", "count", n)
	}
	return err
}

func (o *O) assign(ctx context.Context) error {
	// The kill switch stops warm VMs too, not only new servers. Waiting
	// requests stay queued and fail as "no capacity" after 10 minutes.
	if o.cfg.Paused() {
		return nil
	}
	rows, err := o.cfg.DB.Query(ctx, `SELECT e.id::text, e.size FROM environment e JOIN "user" u ON u.id = e.user_id
		WHERE e.state = 'requested' AND u.banned IS NOT TRUE ORDER BY e.requested_at LIMIT 50`)
	if err != nil {
		return err
	}
	type req struct{ id, size string }
	reqs, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (req, error) {
		var q req
		return q, r.Scan(&q.id, &q.size)
	})
	if err != nil {
		return err
	}
	for _, q := range reqs {
		claimed, err := o.claim(ctx, q.id, q.size)
		if err != nil {
			return err
		}
		if !claimed {
			if _, err := o.createVM(ctx, q.size, q.id); err != nil {
				slog.Warn("no VM for environment", "env", q.id, "err", err)
			}
		}
	}
	return nil
}

// claim hands the best idle VM to an environment (sched.Pick).
func (o *O) claim(ctx context.Context, env, size string) (bool, error) {
	tx, err := o.cfg.DB.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	// A warm VM whose agent the gateway has not seen for three pings is likely
	// gone at the provider: never hand it out (reap deletes it).
	rows, err := tx.Query(ctx, `SELECT id::text, state, paid_until FROM vm
		WHERE size = $1 AND env_id IS NULL AND state IN ('creating','booting','ready') AND quarantine_until IS NULL
		  AND (state <> 'ready' OR last_seen_at > now() - interval '75 seconds')
		FOR UPDATE SKIP LOCKED`, size)
	if err != nil {
		return false, err
	}
	var ids []string
	var vms []sched.VM
	for rows.Next() {
		var id, state string
		var paid time.Time
		if err := rows.Scan(&id, &state, &paid); err != nil {
			return false, err
		}
		ids = append(ids, id)
		vms = append(vms, sched.VM{Ready: state == "ready", PaidUntil: paid})
	}
	if err := rows.Err(); err != nil {
		return false, err
	}
	i := sched.Pick(vms)
	if i < 0 {
		return false, nil
	}
	// The request may have been stopped since assign read it: then the VM stays idle.
	tag, err := tx.Exec(ctx, `UPDATE environment SET vm_id = $2::uuid, state = 'provisioning', updated_at = now()
		WHERE id = $1::uuid AND state = 'requested'`, env, ids[i])
	if err != nil || tag.RowsAffected() == 0 {
		return true, err
	}
	// updated_at stays: reap times a boot from it.
	if _, err := tx.Exec(ctx, `UPDATE vm SET env_id = $2::uuid WHERE id = $1::uuid`, ids[i], env); err != nil {
		return false, err
	}
	slog.Info("claimed VM", "env", env, "vm", ids[i], "warm", vms[i].Ready)
	return true, tx.Commit(ctx)
}

// backoff spaces out creates after provider errors (out of capacity, rate
// limit): 10 s, doubling, at most 5 minutes. Without it every tick calls the
// provider once per waiting request and uses up its hourly API limit.
type backoff struct {
	wait  time.Duration
	until time.Time
}

func (b backoff) next(now time.Time) backoff {
	b.wait = min(max(2*b.wait, 10*time.Second), 5*time.Minute)
	b.until = now.Add(b.wait)
	return b
}

// refused is why createVM declined before it asked the provider.
type refused struct{ code, msg string }

func (r refused) Error() string { return r.msg }

// refusal is the pool_log reason for a failed create.
func refusal(err error) string {
	var r refused
	if errors.As(err, &r) {
		return r.code
	}
	return "create_failed"
}

// createVM inserts the row first so a crash never leaves an untracked server.
func (o *O) createVM(ctx context.Context, size, env string) (string, error) {
	if !o.firewallOK() {
		return "", refused{"firewall", "learner firewall not confirmed"}
	}
	if o.cfg.Paused() {
		return "", refused{"paused", "paused by kill switch"}
	}
	var live int
	if err := o.cfg.DB.QueryRow(ctx, `SELECT count(*) FROM vm WHERE state NOT IN ('deleted')`).Scan(&live); err != nil {
		return "", err
	}
	if live >= o.cfg.MaxVMs {
		return "", refused{"vm_cap", fmt.Sprintf("VM cap %d reached", o.cfg.MaxVMs)}
	}
	if b := o.cooldown[size]; time.Now().Before(b.until) {
		return "", refused{"cooldown", fmt.Sprintf("creates for %s paused after a provider error", size)}
	}
	key := token.Random(32)
	var id string
	err := o.cfg.DB.QueryRow(ctx, `INSERT INTO vm (provider, size, state, env_id, boot_key_hash, paid_until)
		VALUES ($1, $2, 'creating', nullif($3,'')::uuid, $4, now() + interval '1 hour') RETURNING id::text`,
		o.cfg.Driver.Name(), size, env, token.Hash(key)).Scan(&id)
	if err != nil {
		return "", err
	}
	if env != "" {
		tag, err := o.cfg.DB.Exec(ctx, `UPDATE environment SET vm_id = $2::uuid, state = 'provisioning', updated_at = now()
			WHERE id = $1::uuid AND state = 'requested'`, env, id)
		if err == nil && tag.RowsAffected() == 0 {
			err = fmt.Errorf("environment %s is no longer requested", env)
		}
		if err != nil {
			// No server exists yet: drop the row instead of paying for an unwanted VM.
			o.cfg.DB.Exec(ctx, `UPDATE vm SET state = 'deleted', env_id = NULL, deleted_at = now(), updated_at = now() WHERE id = $1::uuid`, id)
			return "", err
		}
	}
	pid, ip, err := o.cfg.Driver.Create(ctx, size, driver.Boot{VMID: id, GatewayURL: o.cfg.GatewayPublic, BootKey: key})
	if err != nil {
		o.m.providerErrors.WithLabelValues("create").Inc()
		o.cooldown[size] = o.cooldown[size].next(time.Now())
		o.cfg.DB.Exec(ctx, `UPDATE vm SET state = 'deleted', error = $2, deleted_at = now(), updated_at = now() WHERE id = $1::uuid`, id, err.Error())
		if env != "" {
			o.cfg.DB.Exec(ctx, `UPDATE environment SET vm_id = NULL, state = 'requested', updated_at = now()
				WHERE id = $1::uuid AND state = 'provisioning' AND vm_id = $2::uuid`, env, id)
		}
		return "", err
	}
	delete(o.cooldown, size)
	_, err = o.cfg.DB.Exec(ctx, `UPDATE vm SET provider_id = $2, ip = nullif($3,''), state = 'booting', created_at = now(),
		paid_until = now() + interval '1 hour', updated_at = now() WHERE id = $1::uuid`, id, pid, ip)
	slog.Info("created VM", "vm", id, "size", size, "env", env)
	return id, err
}

type envVM struct {
	env, user, size, vm, vmState, providerID string
	persist, wasReady, quarantine, off       bool // off: the provider reported the VM powered off
	paid, stopped                            time.Time
}

func (o *O) envs(ctx context.Context, where string) ([]envVM, error) {
	// Only the VM this environment still holds. A stop that recycled the VM but
	// died before it wrote 'stopped' must never reach the VM's next learner.
	rows, err := o.cfg.DB.Query(ctx, `SELECT e.id::text, e.user_id, e.size, e.persist, e.ready_at IS NOT NULL,
		coalesce(v.id::text,''), coalesce(v.state,''), coalesce(v.provider_id,''), coalesce(v.paid_until, now()),
		coalesce(e.stopped_at, e.updated_at), v.quarantine_until IS NOT NULL, coalesce(e.error, '') = 'vm off'
		FROM environment e LEFT JOIN vm v ON v.id = e.vm_id AND v.env_id = e.id WHERE `+where)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (envVM, error) {
		var e envVM
		return e, r.Scan(&e.env, &e.user, &e.size, &e.persist, &e.wasReady, &e.vm, &e.vmState, &e.providerID, &e.paid, &e.stopped, &e.quarantine, &e.off)
	})
}

// async runs fn once per environment at a time.
func (o *O) async(env string, fn func()) {
	if _, busy := o.inflight.LoadOrStore(env, struct{}{}); busy {
		return
	}
	go func() {
		defer o.inflight.Delete(env)
		fn()
	}()
}

// still reports whether the environment and its VM are as a snapshot read them. The
// list is read before the loop starts goroutines: a run that finished in between
// leaves a stale row, and acting on it would restore over a ready lab or archive
// and delete a VM that already went to the next learner.
func (o *O) still(ctx context.Context, e envVM, state string) bool {
	var ok bool
	o.cfg.DB.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM environment e
		LEFT JOIN vm v ON v.id = e.vm_id AND v.env_id = e.id
		WHERE e.id = $1::uuid AND e.state = $2 AND coalesce(v.id::text,'') = $3 AND coalesce(v.state,'') = $4)`,
		e.env, state, e.vm, e.vmState).Scan(&ok)
	return ok
}

func stateKey(user string) string { return "state/" + user + ".tar.gz" }

// evidenceKey is where a quarantined VM's archive goes. The gateway prunes it after 90 days.
func evidenceKey(vm string) string { return "evidence/" + vm + ".tar.gz" }

// activateTimeout covers the restore (480 s) and the cluster wait (180 s) with
// their retries.
var activateTimeout = 12 * time.Minute

// activate restores state into a freshly claimed VM and waits for Kubernetes.
func (o *O) activate(ctx context.Context) error {
	list, err := o.envs(ctx, `e.state = 'provisioning' AND v.state = 'ready'`)
	if err != nil {
		return err
	}
	for _, e := range list {
		o.async(e.env, func() {
			ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), activateTimeout)
			defer cancel()
			o.activating.Store(e.env, cancel)
			defer o.activating.Delete(e.env)
			// A stop cancels; past the deadline the start has failed. Left provisioning,
			// the next tick would restore again until the 20-minute expiry. persist
			// false: a cut restore may leave a fresh cluster, never archive it over the save.
			gone := func() bool {
				if errors.Is(ctx.Err(), context.DeadlineExceeded) {
					o.m.failures.WithLabelValues("cluster_start").Inc()
					slog.Error("start ran past its deadline, stopping environment", "env", e.env)
					wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 30*time.Second)
					defer cancel()
					o.cfg.DB.Exec(wctx, `UPDATE environment SET state = 'stopping', persist = false,
						error = 'did not start in time', stopped_at = now(), updated_at = now()
						WHERE id = $1::uuid AND state = 'provisioning' AND vm_id = $2::uuid`, e.env, e.vm)
				}
				return ctx.Err() != nil
			}
			if !o.still(ctx, e, "provisioning") {
				return
			}
			// Restored workloads run before the terminal opens: log who holds
			// the address from here. No log, no lab.
			var logged bool
			err := o.cfg.DB.QueryRow(ctx, `WITH ins AS (
					INSERT INTO vm_assignment (user_id, environment_id, vm_id, ip)
					SELECT e.user_id, e.id, v.id, v.ip FROM environment e JOIN vm v ON v.id = e.vm_id
					WHERE e.id = $1::uuid AND v.id = $2::uuid AND e.state = 'provisioning'
					ON CONFLICT (environment_id) WHERE ended_at IS NULL DO NOTHING RETURNING 1)
				SELECT EXISTS (SELECT 1 FROM ins) OR EXISTS (SELECT 1 FROM vm_assignment
					WHERE environment_id = $1::uuid AND vm_id = $2::uuid AND ended_at IS NULL)`, e.env, e.vm).Scan(&logged)
			if err != nil {
				o.m.failures.WithLabelValues("assignment_log").Inc()
				slog.Error("assignment log failed, stopping environment", "env", e.env, "err", err)
				o.cfg.DB.Exec(ctx, `UPDATE environment SET state = 'stopping', error = 'assignment log failed', updated_at = now()
					WHERE id = $1::uuid AND state = 'provisioning' AND vm_id = $2::uuid`, e.env, e.vm)
				return
			}
			if !logged {
				return // stopped meanwhile: release takes it from here
			}
			if e.persist {
				if _, err := o.gatewayRetry(ctx, "/internal/restore", map[string]any{"vm_id": e.vm, "key": stateKey(e.user), "script": restoreScript, "timeout": 480}, false); err != nil {
					if gone() {
						return
					}
					// Never archive over state we failed to restore.
					o.m.failures.WithLabelValues("restore").Inc()
					slog.Error("restore failed, environment starts fresh", "env", e.env, "err", err)
					if _, err := o.cfg.DB.Exec(ctx, `UPDATE environment SET persist = false, error = 'restore failed'
						WHERE id = $1::uuid AND state = 'provisioning' AND vm_id = $2::uuid`, e.env, e.vm); err != nil {
						// Unmarked, a stop would archive this fresh cluster over the saved lab.
						// The environment stays provisioning: the next tick restores again.
						slog.Error("restore failure not recorded, next tick retries", "env", e.env, "err", err)
						return
					}
				}
			}
			if _, err := o.gatewayRetry(ctx, "/internal/exec", map[string]any{"vm_id": e.vm, "script": waitScript, "timeout": 180, "kind": "wait"}, true); err != nil {
				if gone() {
					return
				}
				o.m.failures.WithLabelValues("cluster_start").Inc()
				slog.Error("cluster did not start, stopping environment", "env", e.env, "err", err)
				o.cfg.DB.Exec(ctx, `UPDATE environment SET state = 'stopping', persist = false, error = 'cluster did not start', updated_at = now()
					WHERE id = $1::uuid AND state = 'provisioning' AND vm_id = $2::uuid`, e.env, e.vm)
				return
			}
			var waited float64
			// The session runs from ready: queue and boot time do not shorten it. Its own
			// context: a deadline passing now would leave a started cluster provisioning.
			wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 30*time.Second)
			defer cancel()
			if o.cfg.DB.QueryRow(wctx, `UPDATE environment SET state = 'ready', ready_at = now(), last_activity_at = now(),
				expires_at = now() + (expires_at - requested_at), updated_at = now()
				WHERE id = $1::uuid AND state = 'provisioning' AND vm_id = $2::uuid
				RETURNING extract(epoch FROM now() - requested_at)::float8`, e.env, e.vm).Scan(&waited) == nil {
				o.m.ready.Observe(waited)
			}
			slog.Info("environment ready", "env", e.env, "vm", e.vm)
		})
	}
	return nil
}

// release keeps retrying a failed archive for archiveRetry after the first
// failure. A busy gateway (429, all archive slots taken) is no failure: it
// waits its turn, up to archiveGiveUp after the stop, so a stuck archive
// cannot keep a VM running for ever. All attempts of one stop share
// archiveBudget of slot time: the learner is root in the VM and decides how
// each attempt ends, so attempts that each fail just inside these rules must
// not add up. The last attempt may run the gateway's minute of grace over it.
var (
	archiveRetry      = 3 * time.Minute
	archiveGiveUp     = 20 * time.Minute
	archiveBusyGiveUp = time.Hour
	archiveBudget     = 300 * time.Second
)

// release archives state and recycles or deletes the VM (sched.OnRelease).
func (o *O) release(ctx context.Context) error {
	list, err := o.envs(ctx, `e.state = 'stopping'`)
	if err != nil {
		return err
	}
	for _, e := range list {
		// A stop or ban ends a running activation; release follows next tick.
		if c, ok := o.activating.Load(e.env); ok {
			c.(context.CancelFunc)()
		}
		o.async(e.env, func() {
			ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Minute)
			defer cancel()
			if !o.still(ctx, e, "stopping") {
				return
			}
			// Archive only what activation finished restoring: a fresh cluster
			// must never overwrite a saved lab. A quarantined VM goes to evidence,
			// never into the learner's saved lab.
			key, save := stateKey(e.user), e.persist && e.wasReady && e.vmState == "ready"
			if e.quarantine {
				key, save = evidenceKey(e.vm), e.vmState == "ready"
			}
			if save {
				v, _ := o.slotUsed.Load(e.env)
				used, _ := v.(time.Duration)
				began := time.Now()
				if code, err := o.gateway(ctx, "/internal/archive", map[string]any{"vm_id": e.vm, "key": key, "script": archiveScript,
					"timeout": max(1, int((archiveBudget-used)/time.Second))}); err != nil {
					// A gateway rollout or an agent reconnect passes: try again next tick.
					first, giveUp := time.Now(), archiveGiveUp
					if code == http.StatusTooManyRequests {
						// Waiting for a slot is no failure of this lab: agents that hold
						// every slot must not cost other learners their work.
						// ponytail: VMs wait up to an hour. One stop holds a slot for archiveBudget and
						// a minute at most; a budget per account and hour if slots stay taken.
						giveUp = archiveBusyGiveUp
					} else {
						v, _ := o.archiveErr.LoadOrStore(e.env, first)
						first = v.(time.Time)
						// No answer is the gateway going away (a rollout), not the VM: that
						// attempt is not the stop's.
						if code != 0 {
							used += time.Since(began)
							o.slotUsed.Store(e.env, used)
						}
					}
					// Too large stays too large: retrying only streams the 2 GiB again.
					// A stream the gateway cut as stalled, or one that used its whole
					// timeout (504), would hold an archive slot that long again.
					// Without object storage (dev), nothing can be saved at all.
					// A VM the provider reported powered off has no agent to answer:
					// retrying only keeps the lab in stopping.
					if code != http.StatusRequestEntityTooLarge && code != http.StatusGatewayTimeout &&
						code != http.StatusNotImplemented && !(code == http.StatusServiceUnavailable && e.off) &&
						used < archiveBudget && time.Since(first) < archiveRetry && time.Since(e.stopped) < giveUp {
						slog.Warn("archive failed, retrying", "env", e.env, "err", err)
						return
					}
					o.m.failures.WithLabelValues("archive").Inc()
					slog.Error("archive failed, work not saved", "env", e.env, "err", err)
					o.cfg.DB.Exec(ctx, `UPDATE environment SET persist = false WHERE id = $1::uuid`, e.env)
				}
			}
			if e.vm != "" && e.quarantine {
				if _, err := o.cfg.DB.Exec(ctx, quarantineVM, e.vm, e.env); err != nil {
					slog.Error("quarantine not recorded, next tick retries", "vm", e.vm, "err", err)
					return
				}
				slog.Warn("VM quarantined", "vm", e.vm, "env", e.env)
			} else if e.vm != "" {
				if err := o.recycle(ctx, e); err != nil {
					slog.Error("recycle failed", "vm", e.vm, "err", err)
					return
				}
			}
			if _, err := o.cfg.DB.Exec(ctx, `UPDATE environment SET state = 'stopped', stopped_at = coalesce(stopped_at, now()), updated_at = now() WHERE id = $1::uuid`, e.env); err != nil {
				slog.Error("stop not recorded, next tick retries", "env", e.env, "err", err)
				return
			}
			o.archiveErr.Delete(e.env)
			o.slotUsed.Delete(e.env)
			o.cfg.DB.Exec(ctx, `UPDATE vm_assignment SET ended_at = now() WHERE environment_id = $1::uuid AND ended_at IS NULL`, e.env)
			slog.Info("environment stopped", "env", e.env)
		})
	}
	return nil
}

// quarantineVM keeps a quarantined VM as it is for the admin, without its
// agent; endQuarantine deletes it.
const quarantineVM = `UPDATE vm SET state = 'quarantined', agent_key_hash = NULL, updated_at = now()
	WHERE id = $1::uuid AND env_id = $2::uuid AND quarantine_until IS NOT NULL AND state NOT IN ('deleting','deleted')`

func (o *O) recycle(ctx context.Context, e envVM) error {
	// Untouched VMs (still booting) go straight back to the pool.
	if e.vmState == "creating" || e.vmState == "booting" {
		// updated_at stays: reap times a boot from it.
		_, err := o.cfg.DB.Exec(ctx, `UPDATE vm SET env_id = NULL WHERE id = $1::uuid AND env_id = $2::uuid AND quarantine_until IS NULL`, e.vm, e.env)
		return err
	}
	p, err := o.poolState(ctx, e.size)
	if err != nil {
		return err
	}
	// The pool may have paid the next hour while the archive ran: e.paid is from before it.
	if err := o.cfg.DB.QueryRow(ctx, `SELECT paid_until FROM vm WHERE id = $1::uuid`, e.vm).Scan(&e.paid); err != nil {
		return err
	}
	// An hour the pool extended into is billed once it starts: before that,
	// deleting costs nothing more than the hour that runs now.
	if time.Now().Before(e.paid.Add(-time.Hour)) {
		e.paid = e.paid.Add(-time.Hour)
	}
	rebuild := sched.OnRelease(e.paid, time.Now(), p.idle < p.target) == sched.Rebuild
	if rebuild && !o.cfg.Paused() && o.firewallOK() {
		// Swap both keys first: neither the old agent nor a process the last
		// learner left behind with the old boot key may serve the next learner.
		// 'rebuilding' refuses every key until the old system is gone: it can
		// read the new user-data while the rebuild runs.
		key := token.Random(32)
		tag, err := o.cfg.DB.Exec(ctx, `UPDATE vm SET state = 'rebuilding', agent_key_hash = NULL, boot_key_hash = $2,
			generation = generation + 1, ready_at = NULL, updated_at = now()
			WHERE id = $1::uuid AND env_id = $3::uuid AND state IN ('ready','rebuilding') AND quarantine_until IS NULL`, e.vm, token.Hash(key), e.env)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			// Reap already took the VM, or an admin quarantined it after release read it.
			_, err = o.cfg.DB.Exec(ctx, quarantineVM, e.vm, e.env)
			return err
		}
		pid, err := o.cfg.Driver.Rebuild(ctx, e.providerID, driver.Boot{VMID: e.vm, GatewayURL: o.cfg.GatewayPublic, BootKey: key})
		if err != nil {
			o.m.providerErrors.WithLabelValues("rebuild").Inc()
			o.log(ctx, e.size, "delete", "rebuild_failed", p)
			return o.deleteVM(ctx, e.vm, e.providerID)
		}
		why := "paid_time_left"
		if p.idle < p.target {
			why = "below_target"
		}
		o.log(ctx, e.size, "rebuild", why, p)
		_, err = o.cfg.DB.Exec(ctx, `UPDATE vm SET state = 'booting', env_id = NULL, provider_id = $2, updated_at = now()
			WHERE id = $1::uuid AND state = 'rebuilding'`, e.vm, pid)
		slog.Info("rebuilt VM into pool", "vm", e.vm, "paid_left", time.Until(e.paid).Round(time.Minute).String())
		return err
	}
	why := "lab_ended"
	if rebuild {
		why = "firewall"
		if o.cfg.Paused() {
			why = "paused"
		}
	}
	if e.vmState != "deleting" { // a retried delete was logged when it started
		o.log(ctx, e.size, "delete", why, p)
	}
	return o.deleteVM(ctx, e.vm, e.providerID)
}

func (o *O) deleteVM(ctx context.Context, id, providerID string) error {
	o.cfg.DB.Exec(ctx, `UPDATE vm SET state = 'deleting', agent_key_hash = NULL, updated_at = now() WHERE id = $1::uuid`, id)
	if providerID != "" {
		if err := o.cfg.Driver.Delete(ctx, providerID); err != nil {
			o.m.providerErrors.WithLabelValues("delete").Inc()
			return err // stays 'deleting'; the sweeper and reap retry
		}
	}
	_, err := o.cfg.DB.Exec(ctx, `UPDATE vm SET state = 'deleted', env_id = NULL, deleted_at = now(), updated_at = now() WHERE id = $1::uuid`, id)
	slog.Info("deleted VM", "vm", id)
	return err
}

// poolNow is one size's pool as the orchestrator sees it.
type poolNow struct {
	idle, busy, target, reserved, min int
	lambda                            float64 // expected lab starts per hour, this hour of the week
}

// poolState returns idle and busy VMs and the target for one size.
func (o *O) poolState(ctx context.Context, size string) (p poolNow, err error) {
	var override *int
	err = o.cfg.DB.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM vm WHERE size = $1 AND env_id IS NULL AND state IN ('creating','booting','ready')),
		(SELECT count(*) FROM vm WHERE size = $1 AND env_id IS NOT NULL AND state IN ('creating','booting','ready','rebuilding')),
		(SELECT count(*) / 4.0 FROM environment WHERE size = $1 AND requested_at > now() - interval '28 days'
			AND extract(isodow FROM requested_at) = extract(isodow FROM now())
			AND extract(hour FROM requested_at) = extract(hour FROM now())),
		-- A workshop learner's lab holds a reserved VM: it is no longer idle, nor still owed.
		(SELECT coalesce(sum(greatest(r.count - (SELECT count(*) FROM environment e
				JOIN workshop_member m ON m.user_id = e.user_id AND m.workshop_id = r.workshop_id
				WHERE e.size = r.size AND e.state IN ('requested','provisioning','ready')), 0)), 0)
			FROM pool_reservation r WHERE r.size = $1
			AND r.starts_at - interval '10 minutes' < now() AND r.ends_at > now()),
		-- An admin's minimum for this size (pool_scale in the admin MCP) replaces LAB_MIN_POOL's.
		(SELECT CASE WHEN value ~ '^[0-9]{1,3}$' THEN value::int END FROM setting WHERE key = 'lab_min_pool:' || $1)`,
		size).Scan(&p.idle, &p.busy, &p.lambda, &p.reserved, &override)
	// Demand warms only the sizes in LAB_MIN_POOL. Others get VMs on request and
	// for workshop reservations: an idle medium or large VM costs too much.
	if _, ok := o.cfg.MinPool[size]; !ok {
		p.lambda = 0
	}
	p.min = o.cfg.MinPool[size]
	if override != nil {
		// Half the cap at most, so one size never starves the others.
		p.min = min(*override, o.cfg.MaxVMs/2)
	}
	p.target = sched.Target(p.lambda, o.cfg.Boot, p.min) + p.reserved
	return p, err
}

// poolSizes returns the sizes with a minimum, a live VM or a reservation. The
// boundary in pool is the only place a VM's paid hour ends, so it must see every
// size, not only those in LAB_MIN_POOL.
func (o *O) poolSizes(ctx context.Context) (map[string]bool, error) {
	sizes := map[string]bool{}
	for s := range o.cfg.MinPool {
		sizes[s] = true
	}
	rows, err := o.cfg.DB.Query(ctx, `SELECT size FROM vm WHERE state IN ('creating','booting','ready','rebuilding')
		UNION SELECT size FROM pool_reservation WHERE ends_at > now()
		UNION SELECT substr(key, 14) FROM setting WHERE starts_with(key, 'lab_min_pool:')`)
	if err != nil {
		return nil, err
	}
	more, err := pgx.CollectRows(rows, pgx.RowTo[string])
	for _, s := range more {
		sizes[s] = true
	}
	return sizes, err
}

func (o *O) pool(ctx context.Context) error {
	sizes, err := o.poolSizes(ctx)
	if err != nil {
		return err
	}
	for size := range sizes {
		if err := o.poolSize(ctx, size); err != nil {
			return err
		}
	}
	return nil
}

// poolSize fills one size up to its target and decides on the VMs whose paid
// hour ends. Every decision goes to pool_log with its reason.
func (o *O) poolSize(ctx context.Context, size string) error {
	p, err := o.poolState(ctx, size)
	if err != nil {
		return err
	}
	if last, ok := o.targets[size]; !ok || last.target != p.target {
		why := "start"
		switch {
		case !ok:
		case last.reserved != p.reserved:
			why = "reservation"
		case last.lambda != p.lambda:
			why = "demand"
		default:
			why = "min_pool"
		}
		o.log(ctx, size, "target", why, p)
		o.targets[size] = p
	}
	for ; p.idle < p.target; p.idle++ {
		if _, err := o.createVM(ctx, size, ""); err != nil {
			slog.Warn("pool fill stopped", "size", size, "err", err)
			// Once per cause, not every tick.
			if why := refusal(err); o.refused[size] != why {
				o.log(ctx, size, "refuse", why, p)
				o.refused[size] = why
			}
			break
		}
		delete(o.refused, size)
		o.log(ctx, size, "create", "below_target", p)
	}
	if p.idle >= p.target { // the next refusal is news again
		delete(o.refused, size)
	}
	// Paid-hour boundary: extend or drop (sched.AtBoundary).
	// A warm VM silent at its boundary is dropped, never extended: when no
	// agent is left to prove the gateway up, reap cannot judge it. So is a VM
	// whose environment is gone (account deleted) or moved to another VM:
	// nobody would ever stop it.
	rows, err := o.cfg.DB.Query(ctx, `SELECT id::text, env_id IS NOT NULL, coalesce(provider_id,''), paid_until,
		(env_id IS NULL AND state = 'ready' AND last_seen_at < now() - interval '75 seconds')
		OR (env_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM environment e WHERE e.id = vm.env_id AND e.vm_id = vm.id)) FROM vm
		WHERE size = $1 AND state IN ('booting','ready') AND paid_until < now() + $2::interval ORDER BY paid_until`,
		size, fmt.Sprintf("%d seconds", int(sched.DeleteMargin.Seconds())))
	if err != nil {
		return err
	}
	type b struct {
		id, pid        string
		assigned, drop bool
		paid           time.Time
	}
	due, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (b, error) {
		var x b
		return x, r.Scan(&x.id, &x.assigned, &x.pid, &x.paid, &x.drop)
	})
	if err != nil {
		return err
	}
	for _, x := range due {
		why := ""
		switch {
		case x.drop && x.assigned:
			why = "env_gone"
		case x.drop:
			why = "silent"
		case o.cfg.Paused() && !x.assigned:
			why = "paused"
		case sched.AtBoundary(x.assigned, p.idle, p.target) == sched.Drop:
			why = "paid_hour_ending"
		}
		if why != "" {
			o.log(ctx, size, "delete", why, p)
			if err := o.deleteVM(ctx, x.id, x.pid); err != nil {
				return err
			}
			if !x.assigned { // idle counts idle VMs only
				p.idle--
			}
			continue
		}
		if !x.assigned { // a learner's VM extends with the learner's time: no pool decision
			o.log(ctx, size, "extend", "needed", p)
		}
		o.cfg.DB.Exec(ctx, `UPDATE vm SET paid_until = paid_until + interval '1 hour' WHERE id = $1::uuid`, x.id)
	}
	return nil
}

// endQuarantine deletes quarantined VMs whose time is up. Hetzner bills every
// started hour, so an admin sets the time when they quarantine (ADR 0021).
func (o *O) endQuarantine(ctx context.Context) error {
	rows, err := o.cfg.DB.Query(ctx, `SELECT id::text, coalesce(provider_id,'') FROM vm
		WHERE state = 'quarantined' AND quarantine_until < now()`)
	if err != nil {
		return err
	}
	type q struct{ id, pid string }
	due, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (q, error) {
		var x q
		return x, r.Scan(&x.id, &x.pid)
	})
	if err != nil {
		return err
	}
	for _, x := range due {
		slog.Info("quarantine over, deleting VM", "vm", x.id)
		if err := o.deleteVM(ctx, x.id, x.pid); err != nil {
			slog.Error("quarantine delete failed", "vm", x.id, "err", err)
		}
	}
	return nil
}

// silentGrace is how long a warm VM must stay silent after reap first notices
// it. Agents back off to 30 s between reconnects, so after a gateway outage
// they all come back well within it.
var silentGrace = 2 * time.Minute

// due returns the silent VMs whose grace ran out and remembers when it first
// saw the others. A VM missing from ids spoke again and is forgotten.
func (o *O) due(ids []string, now time.Time) map[string]bool {
	out, still := map[string]bool{}, map[string]time.Time{}
	for _, id := range ids {
		first, ok := o.silent[id]
		if !ok {
			first = now
		}
		if now.Sub(first) >= silentGrace {
			out[id] = true
			continue
		}
		still[id] = first
	}
	o.silent = still
	return out
}

// reap deletes VMs that never came up or never finished a rebuild, idle VMs
// whose agent went silent, and retries stuck deletes.
func (o *O) reap(ctx context.Context) error {
	rows, err := o.cfg.DB.Query(ctx, `SELECT id::text, coalesce(provider_id,''), coalesce(env_id::text,''), size, state FROM vm
		WHERE (state IN ('creating','booting','rebuilding') AND updated_at < now() - interval '15 minutes')
		   OR (state = 'deleting' AND updated_at < now() - interval '2 minutes')`)
	if err != nil {
		return err
	}
	type s struct{ id, pid, env, size, state string }
	stuck, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (s, error) {
		var x s
		return x, r.Scan(&x.id, &x.pid, &x.env, &x.size, &x.state)
	})
	if err != nil {
		return err
	}
	// Silent warm VMs. Silence only means something while the gateway is up,
	// which an agent seen in the last minute proves. With the gateway down,
	// nothing counts as silent and nothing gets reaped.
	rows, err = o.cfg.DB.Query(ctx, `SELECT id::text, coalesce(provider_id,''), size FROM vm
		WHERE state = 'ready' AND env_id IS NULL AND last_seen_at < now() - interval '3 minutes'
		  AND EXISTS (SELECT 1 FROM vm v WHERE v.last_seen_at > now() - interval '1 minute')`)
	if err != nil {
		return err
	}
	silent, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (s, error) {
		x := s{state: "silent"}
		return x, r.Scan(&x.id, &x.pid, &x.size)
	})
	if err != nil {
		return err
	}
	ids := make([]string, len(silent))
	for i, x := range silent {
		ids[i] = x.id
	}
	due := o.due(ids, time.Now())
	for _, x := range silent {
		if !due[x.id] {
			continue
		}
		// Only if nobody claimed it since the select.
		tag, err := o.cfg.DB.Exec(ctx, `UPDATE vm SET state = 'deleting', updated_at = now()
			WHERE id = $1::uuid AND state = 'ready' AND env_id IS NULL`, x.id)
		if err == nil && tag.RowsAffected() == 1 {
			stuck = append(stuck, x)
		}
	}
	for _, x := range stuck {
		slog.Warn("reaping stuck VM", "vm", x.id)
		o.m.reaped.Inc()
		// A retried delete was logged when it started.
		if why := map[string]string{"creating": "boot_failed", "booting": "boot_failed", "rebuilding": "rebuild_failed",
			"silent": "silent"}[x.state]; why != "" {
			if p, err := o.poolState(ctx, x.size); err == nil {
				o.log(ctx, x.size, "delete", why, p)
			}
		}
		if x.env != "" {
			// Only while the environment still waits on this VM: a delete retried later
			// must not pull it off the VM it moved to. The wait starts over, with the
			// session length kept, or expire fails the request as 'no capacity'. Twice:
			// while boots keep hanging (a broken snapshot), every try costs a paid hour.
			o.cfg.DB.Exec(ctx, `UPDATE environment SET vm_id = NULL, state = 'requested', requeues = requeues + 1,
				expires_at = expires_at + (now() - requested_at), requested_at = now(), updated_at = now()
				WHERE id = $1::uuid AND state = 'provisioning' AND vm_id = $2::uuid AND requeues < 2`, x.env, x.id)
			tag, _ := o.cfg.DB.Exec(ctx, `UPDATE environment SET vm_id = NULL, state = 'failed', error = 'no capacity', updated_at = now()
				WHERE id = $1::uuid AND state = 'provisioning' AND vm_id = $2::uuid`, x.env, x.id)
			o.m.failures.WithLabelValues("no_capacity").Add(float64(tag.RowsAffected()))
		}
		if err := o.deleteVM(ctx, x.id, x.pid); err != nil {
			slog.Error("reap delete failed", "vm", x.id, "err", err)
		}
	}
	return nil
}

// sweepAsked takes an admin's sweep request (fleet_sweep_orphans in the admin MCP),
// so one request runs one sweep. The sweep itself runs every 5 minutes anyway.
func (o *O) sweepAsked(ctx context.Context) bool {
	tag, err := o.cfg.DB.Exec(ctx, `DELETE FROM setting WHERE key = 'sweep_requested'`)
	return err == nil && tag.RowsAffected() > 0
}

// Sweep deletes provider servers without a live VM row. They cost money and
// nobody would ever notice them otherwise. It returns how many it deleted, and
// an error when it could not look or refused some (see the floor below).
func (o *O) Sweep(ctx context.Context) (int, error) {
	// Assignments: close rows a crash left open, keep 90 days (ADR 0004).
	// now(), not stopped_at: the learner's pods run on the IP until the archive and recycle end.
	o.cfg.DB.Exec(ctx, `UPDATE vm_assignment a SET ended_at = now() FROM environment e
		WHERE a.environment_id = e.id AND a.ended_at IS NULL AND e.state IN ('stopped', 'failed')`)
	o.cfg.DB.Exec(ctx, `UPDATE vm_assignment a SET ended_at = now() WHERE a.ended_at IS NULL
		AND NOT EXISTS (SELECT 1 FROM environment e WHERE e.id = a.environment_id)`)
	o.cfg.DB.Exec(ctx, `DELETE FROM vm_assignment WHERE coalesce(ended_at, started_at) < now() - interval '90 days'`)
	o.cfg.DB.Exec(ctx, `DELETE FROM vm WHERE state = 'deleted' AND deleted_at < now() - interval '90 days'`)
	// Flags (ADR 0021): abuse evidence 90 days, a dismissed flag 30 days after an admin cleared it.
	o.cfg.DB.Exec(ctx, `DELETE FROM lab_flag WHERE last_seen < now() - interval '90 days' OR dismissed_at < now() - interval '30 days'`)
	listed := time.Now()
	st := &sweepStat{At: listed}
	defer func() { o.swept = st }()
	servers, err := o.cfg.Driver.List(ctx)
	if err != nil {
		o.m.providerErrors.WithLabelValues("list").Inc()
		slog.Error("sweep list failed", "err", err)
		st.ListFailed = true
		return 0, fmt.Errorf("sweep list failed: %w", err)
	}
	st.Servers = len(servers)
	ids := make([]string, 0, len(servers))
	var orphans, unknown []driver.Server // unknown: orphans this database never had a row for
	for _, s := range servers {
		ids = append(ids, s.ID)
		var live, known bool
		// A failed lookup is never "orphan": with the database down, every server would go.
		// A server's row outlives it by 90 days, under its provider id or the id in its label.
		if err := o.cfg.DB.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM vm WHERE provider_id = $1 AND state NOT IN ('deleted')),
			EXISTS (SELECT 1 FROM vm WHERE provider_id = $1 OR id::text = $2)`, s.ID, s.VMID).Scan(&live, &known); err != nil {
			slog.Error("sweep stopped: vm lookup failed", "server", s.ID, "err", err)
			st.Partial = true
			return 0, fmt.Errorf("sweep stopped: vm lookup failed: %w", err)
		}
		if live || time.Since(s.Created) < 2*time.Minute {
			continue
		}
		if known {
			orphans = append(orphans, s)
		} else {
			unknown = append(unknown, s)
		}
	}
	st.Orphans = len(orphans) + len(unknown)
	// The floor: an orphan of this database still has its deleted row. Two servers
	// without any row mean the wrong database (a laptop with the dev DATABASE_URL)
	// or an empty one (a new node before its restore), where every learner VM looks
	// like an orphan. Those stay; the orphans this database knows still go. Counting
	// live rows instead would not hold: on an empty database the pool creates a VM
	// of its own within seconds.
	var refused error
	if len(unknown) >= 2 {
		st.Refused = len(unknown)
		refused = fmt.Errorf("sweep refused %d servers: this database never had a VM row for them. Is it the right database?", len(unknown))
		slog.Error(refused.Error(), "servers", len(servers), "orphans", st.Orphans, "refused", st.Refused)
	} else {
		orphans = append(orphans, unknown...)
	}
	for _, s := range orphans {
		if err := o.cfg.Driver.Delete(ctx, s.ID); err != nil {
			o.m.providerErrors.WithLabelValues("delete").Inc()
			slog.Error("sweep delete failed", "server", s.ID, "err", err)
			continue
		}
		st.Deleted++
		o.m.swept.Inc()
		slog.Warn("swept orphan server", "server", s.ID, "vm", s.VMID)
	}
	// The other way round: rows whose server should run but is not on the provider.
	// created_at is reset when the server is created, so a server made after List is no gap.
	if err := o.cfg.DB.QueryRow(ctx, `SELECT count(*) FROM vm WHERE state IN ('booting','ready','rebuilding')
		AND provider_id IS NOT NULL AND provider_id <> ALL($1) AND created_at < $2`, ids, listed).Scan(&st.Missing); err != nil {
		slog.Error("sweep: missing servers lookup failed", "err", err)
		st.Partial = true
	}
	return st.Deleted, refused
}

func (o *O) gateway(ctx context.Context, path string, body any) (int, error) {
	b, _ := json.Marshal(body)
	req, _ := http.NewRequestWithContext(ctx, "POST", o.cfg.GatewayAPI+path, bytes.NewReader(b))
	req.Header.Set("Authorization", "Bearer "+o.cfg.InternalToken)
	req.Header.Set("Content-Type", "application/json")
	res, err := o.http.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	var out bytes.Buffer
	out.ReadFrom(res.Body)
	if res.StatusCode >= 300 && res.StatusCode != http.StatusNoContent {
		return res.StatusCode, fmt.Errorf("%s: %d %s", path, res.StatusCode, bytes.TrimSpace(out.Bytes()))
	}
	if path == "/internal/exec" {
		var r struct {
			Exit   int    `json:"exit_code"`
			Stderr string `json:"stderr"`
		}
		json.Unmarshal(out.Bytes(), &r)
		if r.Exit != 0 {
			return res.StatusCode, fmt.Errorf("exit %d: %s", r.Exit, r.Stderr)
		}
	}
	return res.StatusCode, nil
}

// upHold is how long the gateway must be up before a silent VM counts as lost.
// After an outage, agents reconnect within 30 s and ping every 20 s.
var upHold = time.Minute

// gatewaySteady reports whether agents have proven the gateway up for upHold.
// An agent seen in the last minute proves it, as in reap. A gap in the checks
// (database down, a stalled loop) may hide an outage, so it starts the hold over.
func (o *O) gatewaySteady(ctx context.Context) (bool, error) {
	var up bool
	if err := o.cfg.DB.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM vm WHERE last_seen_at > now() - interval '1 minute')`).Scan(&up); err != nil {
		return false, err
	}
	if !up || time.Since(o.upChecked) > upHold {
		o.upSince = time.Time{}
	}
	o.upChecked = time.Now()
	if up && o.upSince.IsZero() {
		o.upSince = o.upChecked
	}
	return up && time.Since(o.upSince) >= upHold, nil
}

// retryWait is the first pause of gatewayRetry; it doubles up to a minute in all.
var retryWait = 2 * time.Second

// gatewayRetry is gateway for calls that may run while the gateway rolls out or
// the VM's agent reconnects (1 to 30 s). It retries when nothing ran in the VM:
// the gateway was not reached, or it answered 503 (agent offline, storage
// unreachable). A call cut on the way may have started its script, so it runs
// again only if rerun says that is harmless.
func (o *O) gatewayRetry(ctx context.Context, path string, body any, rerun bool) (int, error) {
	for wait := retryWait; ; wait *= 2 {
		code, err := o.gateway(ctx, path, body)
		var dial *net.OpError
		again := code == http.StatusServiceUnavailable ||
			code == 0 && (rerun || errors.As(err, &dial) && dial.Op == "dial")
		if err == nil || !again || wait > 16*retryWait || ctx.Err() != nil {
			return code, err
		}
		slog.Warn("gateway call failed, retrying", "path", path, "err", err)
		select {
		case <-ctx.Done():
			return code, err
		case <-time.After(wait):
		}
	}
}

// Scripts run as root in the environment through the gateway.
// kubelab-k3s is part of images/env. The archive keeps the learner's k3s
// config.yaml and /etc/kubernetes (audit policy, encryption config: ADR 0016),
// so a saved cluster starts with the flags its data needs. Trivy's database
// stays out: it is large and downloads again.
const (
	waitScript    = `kubelab-k3s wait`
	archiveScript = `kubelab-k3s stop >&2 && tar -C / -czf - --ignore-failed-read --exclude=root/.cache/trivy var/lib/rancher/k3s/server/db var/lib/rancher/k3s/server/tls var/lib/rancher/k3s/server/cred var/lib/rancher/k3s/server/token var/lib/rancher/k3s/storage root etc/rancher/k3s/config.yaml etc/kubernetes 2>/dev/null; rc=$?; [ $rc -le 1 ]`
	// A broken archive leaves a fresh cluster, never half a restored one; the
	// exit code still reports the failed restore. A saved config.yaml that keeps
	// k3s from starting moves to /root, so the learner gets a terminal to fix it.
	// Images before ADR 0016 keep the node name in config.yaml: a restore there
	// leaves theirs in place. Starting takes at most 300 s of the 480 s timeout,
	// which leaves the rest for the archive.
	restoreScript = `set -e
d="/var/lib/rancher/k3s/server/db /var/lib/rancher/k3s/server/tls /var/lib/rancher/k3s/server/cred /var/lib/rancher/k3s/storage"
c=/etc/rancher/k3s/config.yaml
x=; [ -f /etc/rancher/k3s/config.yaml.d/00-kubelab.yaml ] || x=--exclude=etc/rancher/k3s/config.yaml
reset() {
  [ -z "$x" ] || return 0
  [ ! -f $c ] || mv $c /root/k3s-config.yaml.broken
  printf '# k3s did not start with the saved config.yaml. It is in /root/k3s-config.yaml.broken.\n' >$c
}
up() {
  end=$(($(date +%s) + 120))
  timeout 120 kubelab-k3s start >&2 || return 1
  until kubectl --kubeconfig /etc/rancher/k3s/k3s.yaml --request-timeout=5s get --raw /readyz >/dev/null 2>&1; do
    [ "$(date +%s)" -lt "$end" ] || return 1
    sleep 2
  done
}
kubelab-k3s stop >&2
rm -rf $d
if ! tar -C / -xzf - --no-same-owner --no-overwrite-dir $x; then rm -rf $d; reset; kubelab-k3s start >&2; exit 1; fi
up || { echo "k3s did not start with the saved config.yaml: starting without it" >&2; kubelab-k3s stop >&2; reset; timeout 120 kubelab-k3s start >&2; }`
)
