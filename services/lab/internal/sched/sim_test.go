package sched

import (
	"math"
	"math/rand/v2"
	"sort"
	"testing"
	"time"
)

// A week of learner sessions at minute resolution. Compares billed VM hours
// and wait times of the scheduler against create-on-arrival, delete-on-leave.

const boot = time.Minute

type session struct {
	at  int // minute of arrival
	dur int // minutes
}

func lambdaAt(minute int) float64 {
	h := (minute / 60) % 24
	switch {
	case h >= 8 && h < 18:
		return 12
	case h >= 18 && h < 23:
		return 6
	default:
		return 1
	}
}

func workload(seed uint64) []session {
	r := rand.New(rand.NewPCG(seed, 1))
	var out []session
	for m := 0; m < 7*24*60; m++ {
		// Poisson arrivals per minute via inversion.
		l := lambdaAt(m) / 60
		k, p, u := 0, math.Exp(-l), r.Float64()
		for s := p; u > s; s += p {
			k++
			p *= l / float64(k)
		}
		for range k {
			d := int(math.Exp(r.NormFloat64()*0.6 + math.Log(30)))
			out = append(out, session{m, min(max(d, 5), 120)})
		}
	}
	return out
}

type result struct {
	billed   int
	waits    []int // seconds
	sessions int
}

func naive(ws []session) result {
	r := result{sessions: len(ws)}
	for _, s := range ws {
		life := time.Duration(s.dur)*time.Minute + boot
		r.billed += int(math.Ceil(life.Hours()))
		r.waits = append(r.waits, int(boot.Seconds()))
	}
	return r
}

type simVM struct {
	created, paidUntil, readyAt time.Time
	busyUntil                   time.Time
	assigned, gone              bool
}

func scheduled(ws []session) result {
	t0 := time.Date(2027, 1, 4, 0, 0, 0, 0, time.UTC)
	at := func(m int) time.Time { return t0.Add(time.Duration(m) * time.Minute) }
	var vms []*simVM
	r := result{sessions: len(ws)}
	i := 0
	create := func(now time.Time) *simVM {
		v := &simVM{created: now, paidUntil: now.Add(time.Hour), readyAt: now.Add(boot)}
		vms = append(vms, v)
		return v
	}
	idle := func() (n int) {
		for _, v := range vms {
			if !v.gone && !v.assigned {
				n++
			}
		}
		return
	}
	for m := 0; m < 7*24*60+180; m++ {
		now := at(m)
		target := Target(lambdaAt(m), boot, 1)
		// Releases.
		for _, v := range vms {
			if v.gone || !v.assigned || now.Before(v.busyUntil) {
				continue
			}
			v.assigned = false
			if OnRelease(v.paidUntil, now, idle() <= target) == Rebuild {
				v.readyAt = now.Add(boot)
			} else {
				v.gone = true
				r.billed += int(v.paidUntil.Sub(v.created).Hours())
			}
		}
		// Arrivals.
		for ; i < len(ws) && ws[i].at == m; i++ {
			var cands []VM
			var idx []*simVM
			for _, v := range vms {
				if !v.gone && !v.assigned {
					cands = append(cands, VM{Ready: !now.Before(v.readyAt), PaidUntil: v.paidUntil})
					idx = append(idx, v)
				}
			}
			var v *simVM
			if p := Pick(cands); p >= 0 {
				v = idx[p]
			} else {
				v = create(now)
			}
			wait := max(v.readyAt.Sub(now), 0)
			v.assigned = true
			v.busyUntil = now.Add(wait + time.Duration(ws[i].dur)*time.Minute)
			r.waits = append(r.waits, int(wait.Seconds()))
		}
		// Pool fill.
		for n := idle(); n < target && m < 7*24*60; n++ {
			create(now)
		}
		// Paid-hour boundary.
		for _, v := range vms {
			if v.gone || !NearBoundary(v.paidUntil, now) {
				continue
			}
			if AtBoundary(v.assigned, idle(), target) == Extend && m < 7*24*60 {
				v.paidUntil = v.paidUntil.Add(time.Hour)
			} else if !v.assigned {
				v.gone = true
				r.billed += int(v.paidUntil.Sub(v.created).Hours())
			} else {
				v.paidUntil = v.paidUntil.Add(time.Hour)
			}
		}
	}
	for _, v := range vms {
		if !v.gone {
			r.billed += int(v.paidUntil.Sub(v.created).Hours())
		}
	}
	return r
}

func pct(xs []int, p float64) int {
	s := append([]int(nil), xs...)
	sort.Ints(s)
	return s[int(float64(len(s)-1)*p)]
}

func TestSimulationBeatsNaive(t *testing.T) {
	ws := workload(42)
	a, b := naive(ws), scheduled(ws)
	t.Logf("sessions %d", a.sessions)
	t.Logf("naive:     %4d billed hours, p50 wait %ds, p95 wait %ds", a.billed, pct(a.waits, .5), pct(a.waits, .95))
	t.Logf("scheduled: %4d billed hours, p50 wait %ds, p95 wait %ds", b.billed, pct(b.waits, .5), pct(b.waits, .95))
	if b.billed >= a.billed {
		t.Errorf("scheduler bills %d hours, naive %d: no saving", b.billed, a.billed)
	}
	if pct(b.waits, .95) != 0 {
		t.Errorf("p95 wait %ds, want warm starts", pct(b.waits, .95))
	}
}

func TestPickPrefersReadyThenSoonestPaid(t *testing.T) {
	now := time.Now()
	vms := []VM{
		{Ready: false, PaidUntil: now.Add(5 * time.Minute)},
		{Ready: true, PaidUntil: now.Add(50 * time.Minute)},
		{Ready: true, PaidUntil: now.Add(10 * time.Minute)},
	}
	if got := Pick(vms); got != 2 {
		t.Fatalf("Pick = %d, want 2", got)
	}
	if Pick(nil) != -1 {
		t.Fatal("Pick(nil) should be -1")
	}
}

func TestOnRelease(t *testing.T) {
	now := time.Now()
	if OnRelease(now.Add(30*time.Minute), now, false) != Rebuild {
		t.Error("paid time left: rebuild")
	}
	if OnRelease(now.Add(2*time.Minute), now, false) != Delete {
		t.Error("hour almost over, pool full: delete")
	}
	if OnRelease(now.Add(2*time.Minute), now, true) != Rebuild {
		t.Error("pool needs it: rebuild")
	}
}

func TestNextPaidUntil(t *testing.T) {
	c := time.Date(2027, 1, 1, 10, 0, 0, 0, time.UTC)
	if got := NextPaidUntil(c, c.Add(61*time.Minute)); !got.Equal(c.Add(2 * time.Hour)) {
		t.Fatalf("got %v", got)
	}
}
