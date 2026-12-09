package gateway

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
	"github.com/natrontech/kubelab/services/lab/internal/tap"
	"github.com/natrontech/kubelab/services/lab/internal/token"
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

// TestSavedFileFlag: a file saved in the editor raises the lab's flag for its
// matching lines, only when the save worked and only with rules, and the save
// never waits for a busy check.
func TestSavedFileFlag(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set")
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	rules, err := tap.Load("../tap/testdata/rules.json")
	if err != nil {
		t.Fatal(err)
	}
	key, user := token.Random(32), "saved-"+token.Random(8)
	var vm, env string
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	_, err = db.Exec(ctx, `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES ($1, 'Test', $1 || '@example.com', true, now(), now())`, user)
	must(err)
	defer db.Exec(ctx, `DELETE FROM "user" WHERE id = $1`, user)
	must(db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, agent_key_hash, paid_until)
		VALUES ('docker', 'test', 'ready', 'x', $1, now() + interval '1 hour') RETURNING id::text`, token.Hash(key)).Scan(&vm))
	defer db.Exec(ctx, `DELETE FROM vm WHERE id::text = $1`, vm)
	must(db.QueryRow(ctx, `INSERT INTO environment (user_id, size, state, vm_id, ready_at, expires_at)
		VALUES ($1, 'test', 'ready', $2::uuid, now(), now() + interval '1 hour') RETURNING id::text`, user, vm).Scan(&env))
	defer db.Exec(ctx, `DELETE FROM lab_flag WHERE environment_id = $1::uuid`, env)

	s := New(Config{DB: db, InternalToken: "t", TapRules: rules})
	ts := httptest.NewServer(s.Handler())
	defer ts.Close()
	// An agent that answers every save with code.
	var code atomic.Int32
	code.Store(http.StatusOK)
	hdr := http.Header{"Authorization": {"Bearer " + key}, "X-Kubelab-Vm": {vm}}
	ws := "ws" + strings.TrimPrefix(ts.URL, "http")
	c, _, err := websocket.Dial(ctx, ws+"/agent/connect", &websocket.DialOptions{HTTPHeader: hdr})
	must(err)
	defer c.CloseNow()
	go func() {
		for {
			var m proto.Open
			if wsjson.Read(ctx, c, &m) != nil {
				return
			}
			if m.Op != "open" {
				continue
			}
			sc, _, err := websocket.Dial(ctx, ws+"/agent/stream?id="+m.ID, &websocket.DialOptions{HTTPHeader: hdr})
			if err != nil {
				return
			}
			for typ := websocket.MessageBinary; typ == websocket.MessageBinary; {
				if typ, _, err = sc.Read(ctx); err != nil {
					return
				}
			}
			wsjson.Write(ctx, sc, proto.Ctrl{Type: "exit", Code: int(code.Load()), Version: "1"})
			sc.Close(websocket.StatusNormalClosure, "")
		}
	}()
	save := func(content string, want int) {
		t.Helper()
		body, _ := json.Marshal(map[string]any{"env_id": env, "user_id": user, "op": "write", "path": "~/scan.sh", "content": []byte(content)})
		var got int
		for range 100 { // the agent may still be connecting
			r := httptest.NewRequest("POST", "/internal/fs", bytes.NewReader(body))
			r.Header.Set("Authorization", "Bearer t")
			w := httptest.NewRecorder()
			s.Handler().ServeHTTP(w, r)
			if got = w.Code; got != http.StatusServiceUnavailable {
				break
			}
			time.Sleep(20 * time.Millisecond)
		}
		if got != want {
			t.Fatalf("save answered %d, want %d", got, want)
		}
	}
	names := func() (n []string) {
		db.QueryRow(ctx, `SELECT names FROM lab_flag WHERE environment_id = $1::uuid AND rule = 'terminal_rule' AND severity = 'medium'`, env).Scan(&n)
		return n
	}
	quiet := func(why string) {
		t.Helper()
		time.Sleep(200 * time.Millisecond)
		if n := names(); n != nil {
			t.Fatalf("%s: flagged %q", why, n)
		}
	}
	const bad = "#!/bin/sh\nnmap -p- 203.0.113.5\n"
	save("#!/bin/sh\necho hi\n", 200)
	quiet("a harmless file")
	code.Store(http.StatusConflict)
	save(bad, 409)
	quiet("a save that failed")
	code.Store(http.StatusOK)
	s.cfg.TapRules = nil
	save(bad, 200)
	quiet("no rules")
	s.cfg.TapRules = rules
	for range cap(s.saves) {
		s.saves <- struct{}{}
	}
	save(bad, 200)
	quiet("busy checks")
	for range cap(s.saves) {
		<-s.saves
	}
	save(bad, 200)
	want := []string{"scanning: in scan.sh: nmap -p- 203.0.113.5"}
	for range 100 {
		if slices.Equal(names(), want) {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Errorf("flag lines %q, want %q", names(), want)
}
