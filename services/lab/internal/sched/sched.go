// Package sched holds the pure scheduling decisions. Hetzner bills every
// started hour while a server exists, so the paid hour is the unit: reuse a VM
// while its hour is paid, delete it just before the next hour starts.
package sched

import (
	"math"
	"time"
)

// Margins around the paid-hour boundary.
const (
	// DeleteMargin: delete or extend this long before paid_until, so the
	// delete call lands before the next hour is billed.
	DeleteMargin = 3 * time.Minute
	// RebuildMargin: a rebuild only pays off if this much paid time is left.
	RebuildMargin = 8 * time.Minute
)

// VM is the scheduler's view of a pool VM.
type VM struct {
	Ready     bool // booted and agent connected
	PaidUntil time.Time
}

// Pick returns the index of the VM to hand to a learner, or -1.
// Ready VMs first, then the one whose paid hour ends soonest: it is the
// cheapest to give away because its hour is already spent.
func Pick(vms []VM) int {
	best := -1
	for i, v := range vms {
		if best == -1 || better(v, vms[best]) {
			best = i
		}
	}
	return best
}

func better(a, b VM) bool {
	if a.Ready != b.Ready {
		return a.Ready
	}
	return a.PaidUntil.Before(b.PaidUntil)
}

// Release decides what to do with a VM a learner just left.
type ReleaseAction int

const (
	Rebuild ReleaseAction = iota // wipe and return to the pool, keeps the paid hour
	Delete                       // not worth keeping
)

// OnRelease: a VM with paid time left is free capacity until its boundary, so
// rebuild it. With little time left, keep it only if the pool needs it,
// because keeping it starts a new paid hour.
func OnRelease(paidUntil, now time.Time, poolWantsMore bool) ReleaseAction {
	if poolWantsMore || paidUntil.Sub(now) > RebuildMargin {
		return Rebuild
	}
	return Delete
}

// BoundaryAction is what happens to a VM just before its paid hour ends.
type BoundaryAction int

const (
	Extend BoundaryAction = iota // keep it: another hour gets billed
	Drop                         // delete it before the next hour
)

// NearBoundary reports whether a VM is inside the decision window.
func NearBoundary(paidUntil, now time.Time) bool {
	return paidUntil.Sub(now) <= DeleteMargin
}

// AtBoundary: an idle pool VM survives into the next hour only if the pool
// would otherwise drop below target. Assigned VMs always extend.
func AtBoundary(assigned bool, available, target int) BoundaryAction {
	if assigned || available <= target {
		return Extend
	}
	return Drop
}

// Target is the number of idle VMs to keep per size. lambda is the expected
// requests per hour for this size in this hour of the week; boot is how long a
// cold VM takes. The pool covers the arrivals during one boot window plus two
// standard deviations (Poisson), never less than min.
func Target(lambda float64, boot time.Duration, min int) int {
	mean := lambda * boot.Hours()
	t := int(math.Ceil(mean + 2*math.Sqrt(mean)))
	if t < min {
		return min
	}
	return t
}

// NextPaidUntil returns the end of the paid hour that covers t for a VM
// created at created.
func NextPaidUntil(created, t time.Time) time.Time {
	if t.Before(created) {
		return created.Add(time.Hour)
	}
	hours := int(t.Sub(created)/time.Hour) + 1
	return created.Add(time.Duration(hours) * time.Hour)
}
