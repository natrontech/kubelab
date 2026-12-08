package orchestrator

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/natrontech/kubelab/services/lab/internal/meter"
)

// TestTraffic: once a minute, each running lab's counts since it started go
// into vm.traffic, without names.
func TestTraffic(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	env := stoppingEnv(t, db, "traffic-test")
	const prefix = "2001:db8:7a:1::/64"
	started := time.Now().Add(-10 * time.Minute).Truncate(time.Second)
	db.Exec(ctx, `UPDATE environment SET state = 'ready', requested_at = $2 WHERE id = $1::uuid`, env, started)
	db.Exec(ctx, `UPDATE vm SET ip = $2 WHERE env_id = $1::uuid`, env, prefix)
	var mu sync.Mutex
	var asked []string
	m := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		if q.Get("prefix") != prefix {
			json.NewEncoder(w).Encode(meter.Counts{})
			return
		}
		if r.Header.Get("Authorization") != "Bearer t" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		mu.Lock()
		asked = append(asked, q.Get("prefix")+" since "+q.Get("since")+" names "+q.Get("names"))
		mu.Unlock()
		json.NewEncoder(w).Encode(meter.Counts{Out: 1200, In: 34000, Requests: 9, ProxyDenied: 2, DNSRefused: 5, Denied: []string{"never.stored"}})
	}))
	defer m.Close()
	o := New(Config{DB: db, Driver: &recorder{}, MeterURL: m.URL, MeterToken: "t"})
	if err := o.traffic(ctx); err != nil {
		t.Fatal(err)
	}
	if err := o.traffic(ctx); err != nil { // within the minute: no second read
		t.Fatal(err)
	}
	mu.Lock()
	if want := prefix + " since " + strconv.FormatInt(started.Unix(), 10) + " names "; len(asked) != 1 || asked[0] != want {
		t.Errorf("meter asked %q, want once %q", asked, want)
	}
	mu.Unlock()
	var got map[string]any
	db.QueryRow(ctx, `SELECT traffic FROM vm WHERE env_id = $1::uuid`, env).Scan(&got)
	if got["env"] != env || got["out"] != 1200.0 || got["dnsRefused"] != 5.0 || got["proxyDenied"] != 2.0 || got["denied"] != nil || got["at"] == nil {
		t.Errorf("vm.traffic %v", got)
	}
}

// TestFlags: rules raise one flag per lab and rule, with refused names only
// as a flag's evidence. The first names stay. A dismissed flag stays
// dismissed until its count grows tenfold.
func TestFlags(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	env := stoppingEnv(t, db, "flags-test")
	const prefix = "2001:db8:7a:2::/64"
	db.Exec(ctx, `UPDATE environment SET state = 'ready' WHERE id = $1::uuid`, env)
	db.Exec(ctx, `UPDATE vm SET ip = $2 WHERE env_id = $1::uuid`, env, prefix)
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM lab_flag WHERE environment_id = $1::uuid`, env) })
	counts := meter.Counts{Out: 1000, Requests: 9, ProxyDenied: 6, Internal: 1, DNSRefused: 12, RefusedNames: 4}
	denied := []string{"10.43.0.1", "pool.example.org", "nul\x00.example"}
	var mu sync.Mutex
	named := 0
	m := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("prefix") != prefix {
			json.NewEncoder(w).Encode(meter.Counts{})
			return
		}
		mu.Lock()
		c := counts
		if r.URL.Query().Get("names") == "1" {
			named++
			c.Denied, c.Refused = denied, []string{"lookup.example"}
		}
		mu.Unlock()
		json.NewEncoder(w).Encode(c)
	}))
	defer m.Close()
	o := New(Config{DB: db, Driver: &recorder{}, MeterURL: m.URL, MeterToken: "t"})
	run := func() {
		o.trafficAt = time.Time{}
		if err := o.traffic(ctx); err != nil {
			t.Fatal(err)
		}
	}
	type flag struct {
		Rule, Severity, Evidence string
		Names                    []string
	}
	flags := func() (out []flag) {
		rows, _ := db.Query(ctx, `SELECT rule, severity, evidence, names FROM lab_flag WHERE environment_id = $1::uuid AND dismissed_at IS NULL ORDER BY rule`, env)
		for rows.Next() {
			var f flag
			rows.Scan(&f.Rule, &f.Severity, &f.Evidence, &f.Names)
			out = append(out, f)
		}
		return out
	}

	run()
	got := flags()
	if len(got) != 2 || got[0].Rule != "internal_target" || got[0].Severity != "high" || got[1].Rule != "proxy_denied" || got[1].Severity != "medium" {
		t.Fatalf("flags %+v, want internal_target high and proxy_denied medium", got)
	}
	if want := "6 proxy requests to names not on the allowlist in the last 15 minutes."; got[1].Evidence != want {
		t.Errorf("evidence %q\nwant %q", got[1].Evidence, want)
	}
	if want := []string{"10.43.0.1", "pool.example.org", "nul?.example"}; !slices.Equal(got[1].Names, want) {
		t.Errorf("names %q, want %q", got[1].Names, want)
	}
	if named != 1 {
		t.Errorf("names asked %d times, want once per lab and minute", named)
	}
	var stored string
	db.QueryRow(ctx, `SELECT traffic::text FROM vm WHERE env_id = $1::uuid`, env).Scan(&stored)
	if strings.Contains(stored, "pool.example.org") {
		t.Errorf("vm.traffic holds names: %s", stored)
	}

	// The next minute refreshes the same flags. Harmless lookups do not push
	// out the first names, and a dismissed flag stays dismissed.
	db.Exec(ctx, `UPDATE lab_flag SET dismissed_at = now(), dismissed_by = 'admin' WHERE environment_id = $1::uuid AND rule = 'internal_target'`, env)
	mu.Lock()
	counts.Out, counts.Internal = 600e6, 9
	denied = []string{"a.example", "b.example"}
	mu.Unlock()
	run()
	var n int
	db.QueryRow(ctx, `SELECT count(*) FROM lab_flag WHERE environment_id = $1::uuid`, env).Scan(&n)
	got = flags()
	if n != 3 || len(got) != 2 || got[0].Rule != "bytes_out" || got[1].Rule != "proxy_denied" {
		t.Fatalf("%d rows, open %+v; want internal_target dismissed, bytes_out and proxy_denied open", n, got)
	}
	if want := []string{"10.43.0.1", "pool.example.org", "nul?.example", "a.example", "b.example"}; !slices.Equal(got[1].Names[:3], want[:3]) || len(got[1].Names) != 5 {
		t.Errorf("names %q, want the first ones kept: %q", got[1].Names, want)
	}

	// Ten times the count at dismissal opens it again.
	mu.Lock()
	counts.Internal = 10
	mu.Unlock()
	run()
	if got = flags(); len(got) != 3 || got[1].Rule != "internal_target" {
		t.Errorf("open %+v; want internal_target open again", got)
	}
}

// TestFlagRetention: abuse evidence goes 90 days after it was last seen, a
// dismissed flag 30 days after an admin cleared it.
func TestFlagRetention(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	rows := map[string]string{ // evidence -> extra columns
		"old":               `last_seen = now() - interval '91 days'`,
		"dismissed long":    `dismissed_at = now() - interval '31 days'`,
		"dismissed lately":  `dismissed_at = now() - interval '5 days'`,
		"open, seen lately": `last_seen = now() - interval '80 days'`,
	}
	for ev, set := range rows {
		if _, err := db.Exec(ctx, `INSERT INTO lab_flag (user_id, environment_id, vm_id, rule, severity, evidence)
			VALUES ('retention-test', gen_random_uuid(), gen_random_uuid(), 'proxy_denied', 'medium', $1)`, ev); err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(ctx, `UPDATE lab_flag SET `+set+` WHERE user_id = 'retention-test' AND evidence = $1`, ev); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() { db.Exec(ctx, `DELETE FROM lab_flag WHERE user_id = 'retention-test'`) })
	New(Config{DB: db, Driver: &listOnly{}}).Sweep(ctx)
	r, _ := db.Query(ctx, `SELECT evidence FROM lab_flag WHERE user_id = 'retention-test' ORDER BY evidence`)
	var kept []string
	for r.Next() {
		var ev string
		r.Scan(&ev)
		kept = append(kept, ev)
	}
	if strings.Join(kept, ", ") != "dismissed lately, open, seen lately" {
		t.Errorf("kept %q", kept)
	}
}
