package orchestrator

import (
	"context"
	"time"

	"github.com/prometheus/client_golang/prometheus"
)

// Every label value here is a fixed string or a size from the vm and
// environment rows, which the web app limits to its plans' sizes.
type meters struct {
	providerErrors  *prometheus.CounterVec // op
	reconcileErrors *prometheus.CounterVec // step
	failures        *prometheus.CounterVec // reason
	ready           prometheus.Histogram
	swept, reaped   prometheus.Counter
}

var (
	providerOps     = []string{"create", "rebuild", "delete", "list", "firewall"}
	reconcileSteps  = []string{"expire", "assign", "activate", "release", "pool", "reap"}
	failureReasons  = []string{"no_capacity", "assignment_log", "restore", "cluster_start", "archive"}
	activeEnvStates = []string{"requested", "provisioning", "ready", "stopping"}
	vmStates        = []string{"creating", "booting", "ready", "rebuilding", "deleting"}

	descVMs       = prometheus.NewDesc("kubelab_vms", "VMs that are not deleted, by state and size.", []string{"state", "size"}, nil)
	descPoolReady = prometheus.NewDesc("kubelab_pool_ready", "Idle VMs that are ready to claim, by size.", []string{"size"}, nil)
	descPoolGoal  = prometheus.NewDesc("kubelab_pool_target", "Idle VMs the pool aims for, by size (demand, minimum and reservations).", []string{"size"}, nil)
	descEnvs      = prometheus.NewDesc("kubelab_environments", "Active environments by state.", []string{"state"}, nil)
	descFirewall  = prometheus.NewDesc("kubelab_learner_firewall_ok", "1 once the learner firewall rules are confirmed. While 0, no VM is created or rebuilt.", nil, nil)
	descPaused    = prometheus.NewDesc("kubelab_labs_paused", "1 while the kill switch blocks new VMs.", nil, nil)
)

func newMeters(reg prometheus.Registerer, o *O) *meters {
	m := &meters{
		providerErrors: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "kubelab_provider_errors_total", Help: "Failed provider calls by operation.",
		}, []string{"op"}),
		reconcileErrors: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "kubelab_reconcile_errors_total", Help: "Reconcile steps that returned an error, by step.",
		}, []string{"step"}),
		failures: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "kubelab_environment_failures_total", Help: "Labs that failed for the learner, by reason. A failed restore starts the lab without its saved state.",
		}, []string{"reason"}),
		ready: prometheus.NewHistogram(prometheus.HistogramOpts{
			Name:    "kubelab_environment_ready_seconds",
			Help:    "Time from the learner's request to a ready environment.",
			Buckets: []float64{5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600},
		}),
		swept:  prometheus.NewCounter(prometheus.CounterOpts{Name: "kubelab_sweeper_deleted_total", Help: "Orphan provider servers the sweeper deleted."}),
		reaped: prometheus.NewCounter(prometheus.CounterOpts{Name: "kubelab_vms_reaped_total", Help: "VMs deleted because they never came up, never finished a rebuild, went silent while warm or a delete hung."}),
	}
	// Known label values start at 0, so rate() and absent() work from the first scrape.
	for _, op := range providerOps {
		m.providerErrors.WithLabelValues(op)
	}
	for _, s := range reconcileSteps {
		m.reconcileErrors.WithLabelValues(s)
	}
	for _, r := range failureReasons {
		m.failures.WithLabelValues(r)
	}
	reg.MustRegister(m.providerErrors, m.reconcileErrors, m.failures, m.ready, m.swept, m.reaped, collector{o})
	return m
}

// collector reads VM, pool and environment counts from Postgres at scrape
// time, so nothing runs while nobody looks.
type collector struct{ o *O }

func (collector) Describe(ch chan<- *prometheus.Desc) {
	for _, d := range []*prometheus.Desc{descVMs, descPoolReady, descPoolGoal, descEnvs, descFirewall, descPaused} {
		ch <- d
	}
}

func (c collector) Collect(ch chan<- prometheus.Metric) {
	o := c.o
	ch <- prometheus.MustNewConstMetric(descFirewall, prometheus.GaugeValue, b2f(o.firewallOK()))
	ch <- prometheus.MustNewConstMetric(descPaused, prometheus.GaugeValue, b2f(o.cfg.Paused()))
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	type key struct{ state, size string }
	vms := map[key]float64{}
	ready := map[string]float64{}
	for size := range o.cfg.MinPool {
		ready[size] = 0
	}
	rows, err := o.cfg.DB.Query(ctx, `SELECT state, size, count(*), count(*) FILTER (WHERE env_id IS NULL AND state = 'ready')
		FROM vm WHERE state <> 'deleted' GROUP BY state, size`)
	if err == nil {
		for rows.Next() {
			var k key
			var n, idle float64
			if err = rows.Scan(&k.state, &k.size, &n, &idle); err != nil {
				break
			}
			vms[k] = n
			ready[k.size] += idle
		}
		rows.Close()
		if err == nil {
			err = rows.Err()
		}
	}
	if err != nil {
		ch <- prometheus.NewInvalidMetric(descVMs, err)
	} else {
		sizes := map[string]bool{}
		for k := range vms {
			sizes[k.size] = true
		}
		for size := range sizes {
			for _, st := range vmStates {
				if _, ok := vms[key{st, size}]; !ok {
					vms[key{st, size}] = 0
				}
			}
		}
		for k, n := range vms {
			ch <- prometheus.MustNewConstMetric(descVMs, prometheus.GaugeValue, n, k.state, k.size)
		}
		for size, n := range ready {
			ch <- prometheus.MustNewConstMetric(descPoolReady, prometheus.GaugeValue, n, size)
		}
	}

	for size := range o.cfg.MinPool {
		_, target, err := o.poolState(ctx, size)
		if err != nil {
			ch <- prometheus.NewInvalidMetric(descPoolGoal, err)
			break
		}
		ch <- prometheus.MustNewConstMetric(descPoolGoal, prometheus.GaugeValue, float64(target), size)
	}

	envs := map[string]float64{}
	for _, st := range activeEnvStates {
		envs[st] = 0
	}
	rows, err = o.cfg.DB.Query(ctx, `SELECT state, count(*) FROM environment
		WHERE state IN ('requested','provisioning','ready','stopping') GROUP BY state`)
	if err == nil {
		for rows.Next() {
			var st string
			var n float64
			if err = rows.Scan(&st, &n); err != nil {
				break
			}
			envs[st] = n
		}
		rows.Close()
		if err == nil {
			err = rows.Err()
		}
	}
	if err != nil {
		ch <- prometheus.NewInvalidMetric(descEnvs, err)
		return
	}
	for st, n := range envs {
		ch <- prometheus.MustNewConstMetric(descEnvs, prometheus.GaugeValue, n, st)
	}
}

func b2f(b bool) float64 {
	if b {
		return 1
	}
	return 0
}
