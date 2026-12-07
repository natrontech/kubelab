package gateway

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/natrontech/kubelab/services/lab/internal/token"
)

// TestQuarantineCutsTheVM: a quarantine drops the VM's /64 from the egress set at
// once, a cleared key ends the agent's tunnel, and a quarantined VM cannot dial in.
func TestQuarantineCutsTheVM(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set")
	}
	defer func(d time.Duration) { agentPing = d }(agentPing)
	agentPing = 50 * time.Millisecond
	ctx := context.Background()
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	key, prefix := token.Random(32), "2001:db8:51:7::/64"
	var vm string
	if err := db.QueryRow(ctx, `INSERT INTO vm (provider, size, state, ip, boot_key_hash, agent_key_hash, paid_until)
		VALUES ('docker', 'test', 'ready', $2, 'x', $1, now() + interval '1 hour') RETURNING id::text`, token.Hash(key), prefix).Scan(&vm); err != nil {
		t.Fatal(err)
	}
	defer db.Exec(ctx, `DELETE FROM vm WHERE id::text = $1`, vm)
	s := New(Config{DB: db, InternalToken: "secret"})
	ts := httptest.NewServer(s.Handler())
	defer ts.Close()
	allowed := func() bool {
		r := httptest.NewRequest("GET", "/internal/egress-prefixes", nil)
		r.Header.Set("Authorization", "Bearer secret")
		w := httptest.NewRecorder()
		s.Handler().ServeHTTP(w, r)
		b, _ := io.ReadAll(w.Body)
		return strings.Contains(string(b), prefix+"\n")
	}
	if !allowed() {
		t.Fatal("a live VM is missing from the egress set")
	}
	hdr := http.Header{"Authorization": {"Bearer " + key}, "X-Kubelab-Vm": {vm}}
	ws := "ws" + strings.TrimPrefix(ts.URL, "http") + "/agent/connect"
	c, _, err := websocket.Dial(ctx, ws, &websocket.DialOptions{HTTPHeader: hdr})
	if err != nil {
		t.Fatal(err)
	}
	defer c.CloseNow()
	closed := make(chan struct{})
	go func() {
		for {
			if _, _, err := c.Read(ctx); err != nil {
				close(closed)
				return
			}
		}
	}()

	// The admin's quarantine: egress goes first, the agent stays for the archive.
	db.Exec(ctx, `UPDATE vm SET quarantine_until = now() + interval '1 hour' WHERE id = $1::uuid`, vm)
	if allowed() {
		t.Error("a VM in quarantine keeps its egress")
	}
	select {
	case <-closed:
		t.Fatal("the tunnel closed before the archive could run")
	case <-time.After(200 * time.Millisecond):
	}
	// Release after the archive: no key, state quarantined.
	db.Exec(ctx, `UPDATE vm SET state = 'quarantined', agent_key_hash = NULL WHERE id = $1::uuid`, vm)
	select {
	case <-closed:
	case <-time.After(5 * time.Second):
		t.Fatal("the agent's tunnel stayed open after its key was cleared")
	}
	_, res, err := websocket.Dial(ctx, ws, &websocket.DialOptions{HTTPHeader: hdr})
	if err == nil || res == nil || res.StatusCode != http.StatusForbidden {
		t.Errorf("a quarantined VM dialed in: %v", err)
	}
}
