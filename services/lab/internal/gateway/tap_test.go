package gateway

import (
	"context"
	"fmt"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/tap"
)

// TestTapFlag: matching lines raise one terminal flag per lab with the lines
// as its evidence, the first 24 and the last 8. A dismissed flag stays
// dismissed for a line it has stored and opens again for a new one. Without
// rules nothing is tapped.
func TestTapFlag(t *testing.T) {
	if New(Config{}).watch(context.Background(), "e", "u", "v", 80) != nil {
		t.Fatal("tap on without rules")
	}
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set")
	}
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	rules, err := tap.Load("../tap/testdata/rules.json")
	if err != nil {
		t.Fatal(err)
	}
	var env, vm string
	db.QueryRow(ctx, `SELECT gen_random_uuid()::text, gen_random_uuid()::text`).Scan(&env, &vm)
	defer db.Exec(ctx, `DELETE FROM lab_flag WHERE environment_id = $1::uuid`, env)
	s := New(Config{DB: db, TapRules: rules})

	type flag struct {
		names     []string
		n         int
		dismissed bool
	}
	// One terminal per batch; closing it writes its lines at once.
	run := func(lines []string, want flag) {
		t.Helper()
		c, cancel := context.WithCancel(ctx)
		w := s.watch(c, env, "tap-test", vm, 80)
		w.In(true, []byte(`{"type":"resize","cols":120,"rows":30}`))
		for _, ln := range lines {
			w.Out(false, []byte("\x1b[?2004h\x1b[1;36mkubelab\x1b[0m:~# "+ln))
			w.In(false, []byte("\r"))
			w.Out(false, []byte("\r\n\x1b[?2004l\r"))
		}
		time.Sleep(50 * time.Millisecond)
		cancel()
		var got flag
		for range 100 {
			var sev, rule string
			err := db.QueryRow(ctx, `SELECT rule, severity, names, n, dismissed_at IS NOT NULL FROM lab_flag WHERE environment_id = $1::uuid`, env).
				Scan(&rule, &sev, &got.names, &got.n, &got.dismissed)
			if err == nil && rule == "terminal_rule" && sev == "medium" && got.n == want.n {
				break
			}
			time.Sleep(20 * time.Millisecond)
		}
		slices.Sort(got.names)
		want.names = slices.Sorted(slices.Values(want.names))
		if !slices.Equal(got.names, want.names) || got.n != want.n || got.dismissed != want.dismissed {
			t.Errorf("after %q:\n got %+v\nwant %+v", lines, got, want)
		}
	}
	nmap := func(i int) string { return fmt.Sprintf("nmap -p- 203.0.113.%d", i) }
	stored := func(ls []string) (out []string) {
		for _, l := range ls {
			out = append(out, "scanning: "+l)
		}
		return out
	}
	var all []string
	for i := 1; i <= 40; i++ {
		all = append(all, nmap(i))
	}
	run(all[:8], flag{stored(all[:8]), 8, false})
	db.Exec(ctx, `UPDATE lab_flag SET dismissed_at = now(), dismissed_by = 'admin' WHERE environment_id = $1::uuid`, env)
	run(all[:1], flag{stored(all[:8]), 9, true})
	run(all[8:16], flag{stored(all[:16]), 17, false})
	run(all[16:24], flag{stored(all[:24]), 25, false})
	run(all[24:32], flag{stored(all[:32]), 33, false})
	// Full: the first 24 stay, the last 8 move.
	run(all[32:40], flag{stored(append(slices.Clone(all[:24]), all[32:40]...)), 41, false})
}
