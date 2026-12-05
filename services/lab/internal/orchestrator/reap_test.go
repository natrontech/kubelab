package orchestrator

import (
	"testing"
	"time"
)

// A warm VM that goes silent is reaped only when it stays silent for the
// grace period, so agents reconnecting after a gateway outage survive.
func TestDueWaitsOutTheGrace(t *testing.T) {
	o := New(Config{})
	t0 := time.Now()
	if d := o.due([]string{"a", "b"}, t0); len(d) != 0 {
		t.Fatalf("first sighting reaped %v", d)
	}
	// b reconnects: it drops out and starts over if it goes silent again.
	if d := o.due([]string{"a"}, t0.Add(silentGrace/2)); len(d) != 0 {
		t.Fatalf("reaped inside the grace: %v", d)
	}
	d := o.due([]string{"a", "b"}, t0.Add(silentGrace))
	if !d["a"] || d["b"] {
		t.Fatalf("due = %v, want only a", d)
	}
	if _, ok := o.silent["b"]; !ok {
		t.Fatal("b should be watched again")
	}
}
