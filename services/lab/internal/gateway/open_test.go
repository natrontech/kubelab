package gateway

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
	"github.com/natrontech/kubelab/services/lab/internal/token"
)

// TestOpenRetry: the agent ignores the first open (a request lost in a dead
// socket) and answers late; open must still return exactly one stream.
func TestOpenRetry(t *testing.T) {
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
	key := token.Random(32)
	var vm string
	// A size no pool uses and a paid hour ahead: an orchestrator running
	// against the same database (make demo) must leave this row alone.
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, agent_key_hash, paid_until)
		VALUES ('docker', 'test', 'ready', 'x', $1, now() + interval '1 hour') RETURNING id::text`, token.Hash(key)).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id::text = $1`, vm)

	streamWait = 300 * time.Millisecond
	s := New(Config{DB: db})
	ts := httptest.NewServer(s.Handler())
	defer ts.Close()
	hdr := http.Header{"Authorization": {"Bearer " + key}, "X-Kubelab-Vm": {vm}}
	ws := "ws" + strings.TrimPrefix(ts.URL, "http")

	c, _, err := websocket.Dial(ctx, ws+"/agent/connect", &websocket.DialOptions{HTTPHeader: hdr})
	if err != nil {
		t.Fatal(err)
	}
	defer c.CloseNow()
	var streams atomic.Int32
	go func() {
		n := 0
		for {
			var m proto.Open
			if err := wsjson.Read(ctx, c, &m); err != nil {
				return
			}
			if m.Op != "open" {
				continue
			}
			n++
			if n == 1 { // lost: dial far too late, must be refused
				go func(id string) {
					time.Sleep(time.Second)
					if sc, _, err := websocket.Dial(ctx, ws+"/agent/stream?id="+id, &websocket.DialOptions{HTTPHeader: hdr}); err == nil {
						streams.Add(1)
						sc.CloseNow()
					}
				}(m.ID)
				continue
			}
			go func(id string) {
				if sc, _, err := websocket.Dial(ctx, ws+"/agent/stream?id="+id, &websocket.DialOptions{HTTPHeader: hdr}); err == nil {
					streams.Add(1)
					sc.Read(ctx)
				}
			}(m.ID)
		}
	}()
	for {
		s.mu.Lock()
		n := len(s.agents)
		s.mu.Unlock()
		if n > 0 {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}

	sc, err := s.open(ctx, vm, proto.Open{Kind: proto.KindExec, Script: "true", Timeout: 1})
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	sc.c.CloseNow()
	close(sc.done)
	time.Sleep(1500 * time.Millisecond)
	if n := streams.Load(); n != 1 {
		t.Fatalf("agent opened %d streams, want 1", n)
	}
}

// TestReplacedAgentFreesLock: an agent that reconnects replaces a socket whose
// peer never answers. The gateway must not wait for that peer while holding the
// lock every terminal, check and archive needs.
func TestReplacedAgentFreesLock(t *testing.T) {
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
	key := token.Random(32)
	var vm string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, boot_key_hash, agent_key_hash, paid_until)
		VALUES ('docker', 'test', 'ready', 'x', $1, now() + interval '1 hour') RETURNING id::text`, token.Hash(key)).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id::text = $1`, vm)
	s := New(Config{DB: db})
	ts := httptest.NewServer(s.Handler())
	defer ts.Close()
	hdr := http.Header{"Authorization": {"Bearer " + key}, "X-Kubelab-Vm": {vm}}
	ws := "ws" + strings.TrimPrefix(ts.URL, "http")
	connected := func(n int) {
		for range 200 {
			s.mu.Lock()
			ok := s.agents[vm] != nil && len(s.agents) >= n
			s.mu.Unlock()
			if ok {
				return
			}
			time.Sleep(10 * time.Millisecond)
		}
		t.Fatal("agent not registered")
	}
	// The first agent never reads: it answers no close frame.
	silent, _, err := websocket.Dial(ctx, ws+"/agent/connect", &websocket.DialOptions{HTTPHeader: hdr})
	if err != nil {
		t.Fatal(err)
	}
	defer silent.CloseNow()
	connected(1)
	first := func() *agentConn { s.mu.Lock(); defer s.mu.Unlock(); return s.agents[vm] }()
	again, _, err := websocket.Dial(ctx, ws+"/agent/connect", &websocket.DialOptions{HTTPHeader: hdr})
	if err != nil {
		t.Fatal(err)
	}
	defer again.CloseNow()
	go again.Read(ctx) // takes the hello
	// Wait until the second socket replaced the first, then time the lock.
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		start := time.Now()
		s.mu.Lock()
		replaced := s.agents[vm] != first
		s.mu.Unlock()
		if took := time.Since(start); took > time.Second {
			t.Fatalf("the lock was held %v while the old agent was closed", took)
		}
		if replaced {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatal("the second agent never replaced the first")
}
