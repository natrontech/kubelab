// Package gateway is the only component learner VMs talk to. Agents dial in,
// browsers open terminals with short-lived tokens, and the web app and the
// orchestrator run scripts through the internal API.
package gateway

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/minio/minio-go/v7"
	"github.com/prometheus/client_golang/prometheus"

	"github.com/natrontech/kubelab/services/lab/internal/proto"
	"github.com/natrontech/kubelab/services/lab/internal/tap"
	"github.com/natrontech/kubelab/services/lab/internal/token"
)

type Config struct {
	DB            *pgxpool.Pool
	TermSecret    []byte
	InternalToken string
	Origins       []string // browser origins allowed to open terminals
	TrustProxy    bool     // take the client IP from X-Forwarded-For
	S3            *minio.Client
	Bucket        string
	MaxArchive    int64
	Metrics       prometheus.Registerer // nil: metrics are kept but never served
	TapRules      *tap.Rules            // nil: the terminal tap is off (ADR 0026)
}

// ponytail: agents and pending streams live in memory, so the gateway runs as
// one replica. Route by VM (consistent hashing or LISTEN/NOTIFY) to scale out.
type Server struct {
	cfg     Config
	mu      sync.Mutex
	agents  map[string]*agentConn
	pending map[string]*pending
	touched sync.Map // env id -> time.Time of the last activity write

	connectBySource, connectByVM *limiter
	fsByEnv, termByEnv, tapByEnv *limiter
	fsBusy                       map[string]int // env id -> file requests in flight, under mu
	termBusy                     map[string]int // env id -> open terminals, under mu
	archives                     chan struct{}  // archive slots: each buffers a 16 MiB upload part
	saves                        chan struct{}  // saved files checked at once, across all labs
	m                            *meters
}

type agentConn struct {
	c       *websocket.Conn
	keyHash string
}

type pending struct {
	vm   string
	ch   chan streamConn // capacity 1, filled at most once
	done bool            // guarded by Server.mu: a stream arrived or open gave up
}

type streamConn struct {
	c    *websocket.Conn
	done chan struct{}
}

func New(cfg Config) *Server {
	if cfg.MaxArchive == 0 {
		cfg.MaxArchive = 2 << 30
	}
	if cfg.Metrics == nil {
		cfg.Metrics = prometheus.NewRegistry()
	}
	s := &Server{cfg: cfg, agents: map[string]*agentConn{}, pending: map[string]*pending{},
		fsBusy: map[string]int{}, termBusy: map[string]int{}, archives: make(chan struct{}, maxArchives), saves: make(chan struct{}, maxSaves),
		// Agents back off from 1 s to 30 s, so a healthy one stays far below these.
		connectBySource: newLimiter(60, time.Minute),
		connectByVM:     newLimiter(12, time.Minute),
		// The editor lists a directory per click and saves per Ctrl+S.
		fsByEnv: newLimiter(120, time.Minute),
		// A tab retries a dropped terminal every 1 to 5 s.
		termByEnv: newLimiter(120, time.Minute),
		// Each terminal writes its matching lines at most once a second; a lab has up to 8.
		tapByEnv: newLimiter(30, time.Minute)}
	s.m = newMeters(cfg.Metrics, s)
	return s
}

// Handler serves the public routes (agents, terminals) and the token-protected
// internal API. Never /metrics: that has its own listener (package metrics).
func (s *Server) Handler() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("ok")) })
	m.HandleFunc("GET /agent/connect", s.agentConnect)
	m.HandleFunc("GET /agent/stream", s.agentStream)
	m.HandleFunc("GET /term", s.term)
	m.HandleFunc("POST /internal/exec", s.internal(s.exec))
	m.HandleFunc("POST /internal/fs", s.internalN(s.fs, 2<<20)) // a 1 MB file, base64
	m.HandleFunc("POST /internal/archive", s.internal(s.archive))
	m.HandleFunc("POST /internal/restore", s.internal(s.restore))
	m.HandleFunc("POST /internal/discard", s.internal(s.discard))
	m.HandleFunc("GET /internal/agents", s.internal(s.listAgents))
	m.HandleFunc("GET /internal/egress-prefixes", s.internal(s.egressPrefixes))
	return m
}

func (s *Server) clientIP(r *http.Request) string {
	if s.cfg.TrustProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			return strings.TrimSpace(parts[len(parts)-1])
		}
	}
	h, _, _ := net.SplitHostPort(r.RemoteAddr)
	return h
}

type vmRow struct {
	state, provider, ip, bootHash, agentHash string
}

func (s *Server) loadVM(ctx context.Context, id string) (vmRow, error) {
	var v vmRow
	err := s.cfg.DB.QueryRow(ctx, `SELECT state, provider, coalesce(ip,''), boot_key_hash, coalesce(agent_key_hash,'')
		FROM vm WHERE id = $1::uuid AND state NOT IN ('quarantined','deleting','deleted')`, id).
		Scan(&v.state, &v.provider, &v.ip, &v.bootHash, &v.agentHash)
	return v, err
}

// isUUID keeps junk ids away from the database.
func isUUID(s string) bool {
	if len(s) != 36 {
		return false
	}
	for i, c := range s {
		switch {
		case i == 8 || i == 13 || i == 18 || i == 23:
			if c != '-' {
				return false
			}
		case !('0' <= c && c <= '9' || 'a' <= c && c <= 'f' || 'A' <= c && c <= 'F'):
			return false
		}
	}
	return true
}

func bearer(r *http.Request) string {
	return strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
}

// ipOK binds agents to their VM's address on providers that give us one. The
// boot key is readable by the learner and survives a rebuild, so it alone
// must not be enough to impersonate the VM for the next learner. Hetzner VMs
// are IPv6-only and v.ip holds their /64: the source address inside it varies.
func (s *Server) ipOK(r *http.Request, v vmRow) bool {
	if v.provider != "hetzner" {
		return true
	}
	return addrIn(s.clientIP(r), v.ip)
}

// addrIn reports whether addr equals ip or lies in ip, an IPv6 /64. Any other
// prefix never matches, so a bad value cannot widen the binding.
func addrIn(addr, ip string) bool {
	a, err := netip.ParseAddr(addr)
	if err != nil {
		return false
	}
	a = a.Unmap()
	if p, err := netip.ParsePrefix(ip); err == nil {
		return p.Addr().Is6() && !p.Addr().Is4In6() && p.Bits() == 64 && p.Contains(a)
	}
	want, err := netip.ParseAddr(ip)
	return err == nil && want.Unmap() == a
}

// agentPing is how often the gateway pings an agent and records it as seen.
var agentPing = 20 * time.Second

func (s *Server) agentConnect(w http.ResponseWriter, r *http.Request) {
	vm, key := r.Header.Get("X-Kubelab-Vm"), bearer(r)
	// Before the database: a flood from one source costs a map lookup.
	if !s.connectBySource.allow(sourceKey(s.clientIP(r)), time.Now()) {
		s.reject(w, "rate_source", http.StatusTooManyRequests)
		return
	}
	if !isUUID(vm) || key == "" {
		s.reject(w, "bad_request", http.StatusForbidden)
		return
	}
	v, err := s.loadVM(r.Context(), vm)
	if err != nil {
		s.reject(w, "unknown_vm", http.StatusForbidden)
		return
	}
	if !s.ipOK(r, v) {
		s.reject(w, "address", http.StatusForbidden)
		return
	}
	// Per VM only for VMs that exist, so callers cannot fill the map with made-up ids.
	if !s.connectByVM.allow(vm, time.Now()) {
		s.reject(w, "rate_vm", http.StatusTooManyRequests)
		return
	}
	h := token.Hash(key)
	var issued string
	switch {
	case v.agentHash != "" && subtle.ConstantTimeCompare([]byte(h), []byte(v.agentHash)) == 1:
		// Reconnect of a known agent. Seen now, not only at the first ping.
		s.cfg.DB.Exec(r.Context(), `UPDATE vm SET last_seen_at = now() WHERE id = $1::uuid`, vm)
	case v.state == "booting" && subtle.ConstantTimeCompare([]byte(h), []byte(v.bootHash)) == 1:
		issued = token.Random(32)
		h = token.Hash(issued)
	default:
		s.reject(w, "bad_key", http.StatusForbidden)
		return
	}
	c, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	c.SetReadLimit(64 << 10)
	if err := wsjson.Write(r.Context(), c, proto.Hello{Op: "hello", AgentKey: issued}); err != nil {
		c.CloseNow()
		return
	}
	// Store the new key only once the agent has it. A key lost on the way would
	// lock the VM out until reap; this way the agent falls back to its boot key.
	if issued != "" {
		tag, err := s.cfg.DB.Exec(r.Context(), `UPDATE vm SET agent_key_hash = $2, state = 'ready', ready_at = now(),
			last_seen_at = now(), updated_at = now() WHERE id = $1::uuid AND state = 'booting'`, vm, h)
		if err != nil || tag.RowsAffected() != 1 {
			s.m.rejected.WithLabelValues("claim").Inc()
			c.Close(websocket.StatusPolicyViolation, "forbidden")
			return
		}
	}
	ac := &agentConn{c: c, keyHash: h}
	s.mu.Lock()
	old := s.agents[vm]
	s.agents[vm] = ac
	s.mu.Unlock()
	// Outside the lock and without the close handshake: a peer that never answers
	// would hold every terminal, check and archive for seconds per reconnect.
	if old != nil {
		old.c.CloseNow()
	}
	slog.Info("agent connected", "vm", vm, "new", issued != "")

	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	// A VM that dies without closing its socket (deleted at the provider)
	// leaves the read below blocked: our own pings find it. last_seen_at tells
	// the orchestrator which warm VMs are alive (claim, reap).
	go func() {
		for {
			select {
			case <-ctx.Done():
				return
			case <-time.After(agentPing):
			}
			pctx, pc := context.WithTimeout(ctx, 10*time.Second)
			err := c.Ping(pctx)
			pc()
			if err != nil {
				c.CloseNow()
				return
			}
			// A rebuild or a quarantine clears the key: that ends the tunnel too.
			// A failed update is the database, not a revoked key.
			tag, err := s.cfg.DB.Exec(ctx, `UPDATE vm SET last_seen_at = now() WHERE id = $1::uuid AND agent_key_hash = $2`, vm, h)
			if err == nil && tag.RowsAffected() == 0 {
				c.CloseNow()
				return
			}
		}
	}()
	for {
		// Agents send nothing but pings (handled by the library); a read
		// error means the socket is gone.
		if _, _, err := c.Read(ctx); err != nil {
			break
		}
	}
	s.mu.Lock()
	if s.agents[vm] == ac {
		delete(s.agents, vm)
	}
	s.mu.Unlock()
	slog.Info("agent disconnected", "vm", vm)
}

// hold counts one more request for key in busy, unless n are already in flight.
// The returned func gives the slot back; nil means busy.
func (s *Server) hold(busy map[string]int, key string, n int) func() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if busy[key] >= n {
		return nil
	}
	busy[key]++
	return func() {
		s.mu.Lock()
		if busy[key]--; busy[key] <= 0 {
			delete(busy, key)
		}
		s.mu.Unlock()
	}
}

// reject refuses an agent connect. The reason is one of rejectReasons, never
// request input; the response says no more than before.
func (s *Server) reject(w http.ResponseWriter, reason string, code int) {
	s.m.rejected.WithLabelValues(reason).Inc()
	msg := "forbidden"
	if code == http.StatusTooManyRequests {
		msg = "too many connects"
	}
	http.Error(w, msg, code)
}

func (s *Server) agentStream(w http.ResponseWriter, r *http.Request) {
	vm, id := r.Header.Get("X-Kubelab-Vm"), r.URL.Query().Get("id")
	s.mu.Lock()
	ac, p := s.agents[vm], s.pending[id]
	s.mu.Unlock()
	if ac == nil || p == nil || p.vm != vm || subtle.ConstantTimeCompare([]byte(token.Hash(bearer(r))), []byte(ac.keyHash)) != 1 {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	// Claim the stream before the handshake: the agent runs its script as soon
	// as its dial succeeds, so a stream open gave up on must fail the dial.
	s.mu.Lock()
	late := p.done
	p.done = true
	s.mu.Unlock()
	if late {
		http.Error(w, "stream expired or duplicate", http.StatusGone)
		return
	}
	c, err := websocket.Accept(w, r, nil)
	if err != nil {
		p.ch <- streamConn{} // open gets no stream; the agent's dial failed, so nothing ran
		return
	}
	c.SetReadLimit(1 << 20)
	sc := streamConn{c: c, done: make(chan struct{})}
	p.ch <- sc
	<-sc.done
}

var (
	errOffline  = errors.New("environment agent is offline")
	errNotReady = errors.New("environment not ready")
	errNotYours = errors.New("not your environment")
	errLookup   = errors.New("environment lookup failed, try again") // the database, not the environment
	errTooLarge = errors.New("archive too large")
	errStalled  = errors.New("archive stream stalled")
)

const (
	maxTerminals = 8 // per environment: tabs and reconnects, not a flood from one token
	maxArchives  = 8 // at once, across all VMs
	maxSaves     = 2 // at once, across all VMs: each is a core for tens of milliseconds
)

// An archive stream gets archiveFirst for its first byte, then archiveWindow of
// waiting for every archiveFloor bytes. The learner is root in the VM and can
// make the stream never end, and it holds one of maxArchives slots until it does.
// An honest stream is silent only while k3s stops, before tar starts: seconds,
// and at most the 90 s systemd gives the unit plus the 60 s the stop script waits
// for the process (images/env/kubelab-k3s). After that tar and gzip write all the
// time. Their slowest output is a file of zeros, 1 MiB for each GiB read
// (gzip -6). So the floor asks the VM to read and compress 9 MB a second, far
// below its disk and one core.
// This cuts a stream that sends nothing. One that stays above the floor holds
// its slot until the timeout plus a minute: the orchestrator bounds that per
// stop (archiveBudget).
var (
	archiveFirst  = 3 * time.Minute // vars so tests can shorten them
	archiveWindow = 2 * time.Minute
	archiveFloor  = 1 << 20
)

var (
	errNoStream = errors.New("agent did not open the stream")
	streamWait  = 15 * time.Second // a var so tests can shorten it
)

// open asks the VM's agent for a new stream and waits for it to dial in. A
// loaded VM can drop its control socket and reconnect while the request sits
// in a dead buffer, so a missing stream is asked for once more. Retrying is
// safe: the agent runs nothing until its stream is accepted.
func (s *Server) open(ctx context.Context, vm string, o proto.Open) (streamConn, error) {
	sc, err := s.openOnce(ctx, vm, o)
	if errors.Is(err, errNoStream) {
		slog.Warn("agent did not open the stream, retrying", "vm", vm)
		sc, err = s.openOnce(ctx, vm, o)
	}
	return sc, err
}

func (s *Server) openOnce(ctx context.Context, vm string, o proto.Open) (streamConn, error) {
	s.mu.Lock()
	ac := s.agents[vm]
	s.mu.Unlock()
	if ac == nil {
		return streamConn{}, errOffline
	}
	// The agent key must still be current: a rebuild clears it.
	var cur string
	if err := s.cfg.DB.QueryRow(ctx, `SELECT coalesce(agent_key_hash,'') FROM vm WHERE id = $1::uuid`, vm).Scan(&cur); err != nil || cur != ac.keyHash {
		return streamConn{}, errOffline
	}
	o.Op, o.ID = "open", token.Random(16)
	p := &pending{vm: vm, ch: make(chan streamConn, 1)}
	s.mu.Lock()
	s.pending[o.ID] = p
	s.mu.Unlock()
	defer func() { s.mu.Lock(); delete(s.pending, o.ID); s.mu.Unlock() }()
	if err := wsjson.Write(ctx, ac.c, o); err != nil {
		return streamConn{}, errOffline
	}
	var err error
	select {
	case sc := <-p.ch:
		if sc.c == nil {
			return streamConn{}, errNoStream
		}
		return sc, nil
	case <-time.After(streamWait):
		err = errNoStream
	case <-ctx.Done():
		err = ctx.Err()
	}
	// Give up, unless a stream slipped in just now.
	s.mu.Lock()
	late := p.done
	p.done = true
	s.mu.Unlock()
	if !late {
		return streamConn{}, err
	}
	sc := <-p.ch
	if sc.c == nil {
		return streamConn{}, err
	}
	if err == errNoStream {
		return sc, nil
	}
	sc.c.CloseNow()
	close(sc.done)
	return streamConn{}, err
}

func (s *Server) touch(ctx context.Context, env string) {
	if t, ok := s.touched.Load(env); ok && time.Since(t.(time.Time)) < 30*time.Second {
		return
	}
	s.touched.Store(env, time.Now())
	s.cfg.DB.Exec(ctx, `UPDATE environment SET last_activity_at = now() WHERE id = $1::uuid`, env)
}

func (s *Server) readyVM(ctx context.Context, env, user string) (string, error) {
	var vm, owner string
	err := s.cfg.DB.QueryRow(ctx, `SELECT vm_id::text, user_id FROM environment WHERE id = $1::uuid AND state = 'ready' AND vm_id IS NOT NULL`, env).Scan(&vm, &owner)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", errNotReady
	}
	if err != nil {
		return "", errLookup
	}
	if user != "" && owner != user {
		return "", errNotYours
	}
	return vm, nil
}

// term serves a browser terminal. The token binds environment, user and expiry.
func (s *Server) term(w http.ResponseWriter, r *http.Request) {
	env, user, err := token.Verify(s.cfg.TermSecret, r.URL.Query().Get("token"), time.Now())
	if err == nil && user == "" {
		err = errors.New("invalid token") // readyVM skips the owner check without a user
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}
	// Before the lookup: a token works for 60 s, and each GET would query Postgres.
	if !s.termByEnv.allow(env, time.Now()) {
		http.Error(w, "too many terminal connections", http.StatusTooManyRequests)
		return
	}
	vm, err := s.readyVM(r.Context(), env, user)
	if errors.Is(err, errLookup) {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusConflict)
		return
	}
	free := s.hold(s.termBusy, env, maxTerminals)
	if free == nil {
		http.Error(w, "too many terminals", http.StatusTooManyRequests)
		return
	}
	defer free()
	b, err := websocket.Accept(w, r, &websocket.AcceptOptions{OriginPatterns: s.cfg.Origins})
	if err != nil {
		return
	}
	defer b.CloseNow()
	b.SetReadLimit(64 << 10)
	// The browser sends its size. Too large clamps to 65535, anything unparsable is 0 and the agent raises it to its minimum.
	cols, _ := strconv.ParseUint(r.URL.Query().Get("cols"), 10, 16)
	rows, _ := strconv.ParseUint(r.URL.Query().Get("rows"), 10, 16)
	ctx := r.Context()
	a, err := s.open(ctx, vm, proto.Open{Kind: proto.KindPTY, Cols: uint16(cols), Rows: uint16(rows)})
	if err != nil {
		b.Close(websocket.StatusTryAgainLater, err.Error())
		return
	}
	defer close(a.done)
	defer a.c.CloseNow()
	// The agent reads the PTY in 32 KiB: a larger frame would sit in memory while paced.
	a.c.SetReadLimit(64 << 10)
	s.m.terminals.Inc()
	defer s.m.terminals.Dec()
	s.touch(ctx, env)
	t := s.watch(ctx, env, user, vm, int(cols))

	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	// A stop or a suspension ends the session, not just the next one.
	go func() {
		t := time.NewTicker(15 * time.Second)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				// A failed lookup is the database, not a stop: keep the session.
				if v, err := s.readyVM(ctx, env, user); ctx.Err() == nil && !errors.Is(err, errLookup) && (err != nil || v != vm) {
					b.Close(websocket.StatusGoingAway, "environment stopped")
					cancel()
					return
				}
			}
		}
	}()
	pace := func(p *pacer, n int) bool {
		d := p.wait(n, time.Now())
		if d == 0 {
			return true
		}
		select {
		case <-ctx.Done():
			return false
		case <-time.After(d):
			return true
		}
	}
	go func() {
		defer cancel()
		var down pacer
		for {
			typ, data, err := a.c.Read(ctx)
			if err != nil {
				return
			}
			t.Out(typ == websocket.MessageText, data)
			if !pace(&down, len(data)) || b.Write(ctx, typ, data) != nil {
				return
			}
		}
	}()
	var up pacer
	for {
		typ, data, err := b.Read(ctx)
		if err != nil {
			return
		}
		t.In(typ == websocket.MessageText, data)
		if !pace(&up, len(data)) || a.c.Write(ctx, typ, data) != nil {
			return
		}
		s.touch(ctx, env)
	}
}

// tapEvidence warns the admin: the learner controls what their terminal shows.
const tapEvidence = "Lines in the terminal, or in a file saved in the editor, matched the abuse rules. The learner controls what the terminal shows: a line can also be a program's output."

// watch taps a terminal for lines that match the abuse rules (ADR 0026).
// Without rules it returns nil, which taps nothing.
func (s *Server) watch(ctx context.Context, env, user, vm string, cols int) *tap.Session {
	if s.cfg.TapRules == nil {
		return nil
	}
	return tap.Start(ctx, s.cfg.TapRules, cols, func(lines []string) { s.tapFlag(ctx, env, user, vm, lines) }, s.m.tapDropped.Inc)
}

// tapSaved checks a file the learner saved in the editor against the abuse
// rules, in the background: the save never waits for it. While maxSaves checks
// run, the file is skipped.
func (s *Server) tapSaved(env, user, vm, file string, b []byte) {
	rules := s.cfg.TapRules
	if rules == nil {
		return
	}
	select {
	case s.saves <- struct{}{}:
	default:
		s.m.tapDropped.Inc()
		return
	}
	go func() {
		defer func() {
			<-s.saves
			// As in the tap: a bug costs this check, never the gateway.
			if v := recover(); v != nil {
				slog.Error("saved file check stopped", "panic", v)
			}
		}()
		lines, whole := rules.Saved(file, b)
		if !whole {
			s.m.tapDropped.Inc()
		}
		if len(lines) > 0 {
			s.tapFlag(context.Background(), env, user, vm, lines)
		}
	}()
}

// tapFlag raises the lab's one flag for lines that matched. Only these lines
// are stored, as the flag's evidence.
func (s *Server) tapFlag(ctx context.Context, env, user, vm string, lines []string) {
	s.m.tapHits.Add(float64(len(lines)))
	if !s.tapByEnv.allow(env, time.Now()) {
		s.m.tapDropped.Inc()
		return
	}
	// The lines outlive a closed tab, never a stuck database.
	c, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	// names keeps the first 24 lines and the last 8. A dismissed flag opens
	// again for a line it has not stored.
	if _, err := s.cfg.DB.Exec(c, `INSERT INTO lab_flag AS f (user_id, environment_id, vm_id, rule, severity, evidence, names, n)
		VALUES ($1, $2::uuid, $3::uuid, 'terminal_rule', 'medium', $4, $5::text[], cardinality($5::text[]))
		ON CONFLICT (environment_id, rule) DO UPDATE SET vm_id = excluded.vm_id, last_seen = now(), evidence = excluded.evidence,
			names = (SELECT CASE WHEN cardinality(m) <= 32 THEN m ELSE m[1:24] || m[cardinality(m)-7:] END
				FROM (SELECT f.names || array(SELECT unnest(excluded.names) EXCEPT SELECT unnest(f.names)) AS m) x),
			n = f.n + excluded.n,
			dismissed_at = CASE WHEN excluded.names <@ f.names THEN f.dismissed_at END,
			dismissed_by = CASE WHEN excluded.names <@ f.names THEN f.dismissed_by END`,
		user, env, vm, tapEvidence, lines); err != nil {
		slog.Error("terminal flag", "env", env, "err", err)
	}
}

// termRate caps one terminal in each direction. Without it, `cat /dev/urandom`
// in eight tabs, drained by a script, takes the platform node's CPU and uplink
// from everyone else. A person reads far less; a large paste still passes at once.
// ponytail: per terminal, so a lab gets 8 x termRate; a bucket per lab if that is too much.
const termRate = 512 << 10 // bytes per second

// pacer keeps one stream under termRate after a second of burst.
type pacer struct{ next time.Time }

// frameCost is the least a frame counts: empty frames still cost a read, a
// write and a TLS record each.
const frameCost = 1 << 10

// wait returns how long to hold a frame of n bytes.
func (p *pacer) wait(n int, now time.Time) time.Duration {
	n = max(n, frameCost)
	if p.next.Before(now) {
		p.next = now
	}
	p.next = p.next.Add(time.Duration(n) * time.Second / termRate)
	return max(0, p.next.Sub(now)-time.Second)
}

func (s *Server) internal(h func(http.ResponseWriter, *http.Request)) http.HandlerFunc {
	return s.internalN(h, 1<<20)
}

// internalN is internal with a body limit of n bytes.
func (s *Server) internalN(h func(http.ResponseWriter, *http.Request), n int64) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if s.cfg.InternalToken == "" || subtle.ConstantTimeCompare([]byte(bearer(r)), []byte(s.cfg.InternalToken)) != 1 {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, n)
		h(w, r)
	}
}

type execReq struct {
	Env     string `json:"env_id"`
	VM      string `json:"vm_id"`
	Script  string `json:"script"`
	Timeout int    `json:"timeout"`
	Key     string `json:"key"`
	Kind    string `json:"kind"` // check, setup or wait: a metrics label, anything else counts as other
}

func (s *Server) decode(w http.ResponseWriter, r *http.Request) (execReq, string, bool) {
	var q execReq
	if err := json.NewDecoder(r.Body).Decode(&q); err != nil || q.Script == "" {
		http.Error(w, "bad request", http.StatusBadRequest)
		return q, "", false
	}
	q.Timeout = min(max(q.Timeout, 1), 600)
	vm := q.VM
	if q.Env != "" {
		v, err := s.readyVM(r.Context(), q.Env, "")
		if err != nil {
			http.Error(w, err.Error(), http.StatusConflict)
			return q, "", false
		}
		vm = v
		s.touch(r.Context(), q.Env)
	}
	if vm == "" {
		http.Error(w, "env_id or vm_id required", http.StatusBadRequest)
		return q, "", false
	}
	return q, vm, true
}

type execResult struct {
	Exit      int    `json:"exit_code"`
	Stdout    string `json:"stdout"`
	Stderr    string `json:"stderr"`
	Truncated bool   `json:"truncated"`
}

// capOutput appends b to buf up to proto.MaxExecOutput and reports whether
// the output was cut.
func capOutput(buf, b []byte, cut bool) ([]byte, bool) {
	if room := proto.MaxExecOutput - len(buf); room > 0 {
		buf = append(buf, b[:min(len(b), room)]...)
	}
	return buf, cut || len(buf) >= proto.MaxExecOutput
}

// collect reads a stream until the exit frame, passing binary frames to out.
func collect(ctx context.Context, c *websocket.Conn, out func([]byte) error) (proto.Ctrl, error) {
	for {
		typ, data, err := c.Read(ctx)
		if err != nil {
			return proto.Ctrl{}, fmt.Errorf("stream ended without exit: %w", err)
		}
		if typ == websocket.MessageBinary {
			if err := out(data); err != nil {
				return proto.Ctrl{}, err
			}
			continue
		}
		var m proto.Ctrl
		if json.Unmarshal(data, &m) == nil && m.Type == "exit" {
			if len(m.Stderr) > proto.MaxStderr {
				m.Stderr = m.Stderr[:proto.MaxStderr]
			}
			return m, nil
		}
	}
}

func (s *Server) exec(w http.ResponseWriter, r *http.Request) {
	q, vm, ok := s.decode(w, r)
	if !ok {
		return
	}
	start, result := time.Now(), "error"
	defer func() { s.m.observe(scriptKind(q.Kind), start, result) }()
	ctx, cancel := context.WithTimeout(r.Context(), time.Duration(q.Timeout+20)*time.Second)
	defer cancel()
	sc, err := s.open(ctx, vm, proto.Open{Kind: proto.KindExec, Script: q.Script, Timeout: q.Timeout})
	if err != nil {
		result = outcome(0, err)
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	defer close(sc.done)
	defer sc.c.CloseNow()
	var res execResult
	var buf []byte
	end, err := collect(ctx, sc.c, func(b []byte) error {
		buf, res.Truncated = capOutput(buf, b, res.Truncated)
		return nil
	})
	result = outcome(end.Code, err)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	res.Exit, res.Stdout, res.Stderr = end.Code, string(buf), end.Stderr
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(res)
}

// archive runs a script whose stdout is a tarball and stores it under key.
// It writes to a temporary object first so a failed run keeps the old state.
func (s *Server) archive(w http.ResponseWriter, r *http.Request) {
	if s.cfg.S3 == nil {
		http.Error(w, "object storage not configured", http.StatusNotImplemented)
		return
	}
	q, vm, ok := s.decode(w, r)
	if !ok || q.Key == "" {
		return
	}
	start, result := time.Now(), "error"
	defer func() { s.m.observe("archive", start, result) }()
	ctx, cancel := context.WithTimeout(r.Context(), time.Duration(q.Timeout+60)*time.Second)
	defer cancel()
	// A workshop that ends at once must not take the gateway's memory with it.
	// 429 at once: the orchestrator tries again next tick and does not count it
	// as a failure, so waiting here would only eat the archive's own timeout.
	select {
	case s.archives <- struct{}{}:
		defer func() { <-s.archives }()
	default:
		http.Error(w, "archive slots busy", http.StatusTooManyRequests)
		return
	}
	sc, err := s.open(ctx, vm, proto.Open{Kind: proto.KindExec, Script: q.Script, Timeout: q.Timeout})
	if err != nil {
		result = outcome(0, err)
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	defer close(sc.done)
	defer sc.c.CloseNow()

	tmp := q.Key + ".tmp"
	pr, pw := io.Pipe()
	put := make(chan error, 1)
	go func() {
		_, err := s.cfg.S3.PutObject(ctx, s.cfg.Bucket, tmp, pr, -1, minio.PutObjectOptions{ContentType: "application/gzip", PartSize: 16 << 20})
		pr.CloseWithError(err)
		put <- err
	}()
	// See archiveFirst. Only waiting for the agent counts, for the cut and for
	// the 504 below: while an S3 part uploads, pw.Write blocks and the gateway
	// reads nothing.
	sctx, stall := context.WithCancelCause(ctx)
	defer stall(nil)
	left, due, asked := archiveFirst, archiveFloor, time.Now()
	timer := time.AfterFunc(left, func() { stall(errStalled) })
	defer timer.Stop()
	var n int64
	var waited time.Duration // for the agent
	started, storage := false, false
	end, err := collect(sctx, sc.c, func(b []byte) error {
		timer.Stop()
		if n += int64(len(b)); n > s.cfg.MaxArchive {
			return errTooLarge
		}
		d := time.Since(asked)
		waited, left = waited+d, left-d
		if due -= len(b); due <= 0 || !started {
			left, due, started = archiveWindow, archiveFloor, true
		}
		if _, err := pw.Write(b); err != nil {
			storage = true
			return err
		}
		asked = time.Now()
		timer.Reset(left)
		return nil
	})
	waited += time.Since(asked)
	if err != nil && context.Cause(sctx) == errStalled {
		err = errStalled
	}
	if result = outcome(end.Code, err); result == "failed" {
		err = fmt.Errorf("archive script exited %d: %s", end.Code, end.Stderr)
	}
	if err != nil {
		pw.CloseWithError(err)
		<-put
		s.cfg.S3.RemoveObject(context.Background(), s.cfg.Bucket, tmp, minio.RemoveObjectOptions{})
		code := http.StatusBadGateway
		switch {
		case errors.Is(err, errTooLarge):
			code = http.StatusRequestEntityTooLarge // the orchestrator gives up at once
		case storage:
			// Object storage failed, not the stream: another try may pass.
		case errors.Is(err, errStalled), waited >= time.Duration(q.Timeout)*time.Second:
			// And here: a stream that stalled, or made the gateway wait its whole
			// timeout, would do so again and hold the slot again.
			code = http.StatusGatewayTimeout
		}
		http.Error(w, err.Error(), code)
		return
	}
	pw.Close()
	if err := <-put; err != nil {
		result = "error"
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	if _, err := s.cfg.S3.CopyObject(ctx, minio.CopyDestOptions{Bucket: s.cfg.Bucket, Object: q.Key}, minio.CopySrcOptions{Bucket: s.cfg.Bucket, Object: tmp}); err != nil {
		result = "error"
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	s.cfg.S3.RemoveObject(ctx, s.cfg.Bucket, tmp, minio.RemoveObjectOptions{})
	json.NewEncoder(w).Encode(map[string]int64{"bytes": n})
}

// restore streams the object under key into a script's stdin.
// 204 when there is nothing to restore.
func (s *Server) restore(w http.ResponseWriter, r *http.Request) {
	if s.cfg.S3 == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	q, vm, ok := s.decode(w, r)
	if !ok || q.Key == "" {
		return
	}
	start, result := time.Now(), "error"
	ctx, cancel := context.WithTimeout(r.Context(), time.Duration(q.Timeout+60)*time.Second)
	defer cancel()
	obj, err := s.cfg.S3.GetObject(ctx, s.cfg.Bucket, q.Key, minio.GetObjectOptions{})
	if err == nil {
		_, err = obj.Stat()
	}
	if err != nil {
		if minio.ToErrorResponse(err).Code == "NoSuchKey" {
			w.WriteHeader(http.StatusNoContent) // nothing saved, nothing run
			return
		}
		s.m.observe("restore", start, result)
		// Nothing ran yet: 503 tells the orchestrator to try again.
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	defer func() { s.m.observe("restore", start, result) }()
	defer obj.Close()
	sc, err := s.open(ctx, vm, proto.Open{Kind: proto.KindExec, Script: q.Script, Timeout: q.Timeout, Stdin: true})
	if err != nil {
		result = outcome(0, err)
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	defer close(sc.done)
	defer sc.c.CloseNow()
	go func() {
		buf := make([]byte, 256<<10)
		for {
			n, err := obj.Read(buf)
			if n > 0 && sc.c.Write(ctx, websocket.MessageBinary, buf[:n]) != nil {
				return
			}
			if err != nil {
				wsjson.Write(ctx, sc.c, proto.Ctrl{Type: "eof"})
				return
			}
		}
	}()
	end, err := collect(ctx, sc.c, func([]byte) error { return nil })
	if result = outcome(end.Code, err); result == "failed" {
		err = fmt.Errorf("restore script exited %d: %s", end.Code, end.Stderr)
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	json.NewEncoder(w).Encode(map[string]bool{"restored": true})
}

func (s *Server) listAgents(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	ids := make([]string, 0, len(s.agents))
	for id := range s.agents {
		ids = append(ids, id)
	}
	s.mu.Unlock()
	json.NewEncoder(w).Encode(ids)
}

// egressPrefixes lists the /64 of every live learner VM, one per line. The
// platform node loads them into the nftables set that guards the egress
// services (ADR 0004), so only our VMs reach the resolver, proxy and mirror.
// A quarantine takes the VM out at once, while its archive still runs over
// the tunnel.
func (s *Server) egressPrefixes(w http.ResponseWriter, r *http.Request) {
	rows, err := s.cfg.DB.Query(r.Context(), `SELECT ip FROM vm WHERE state NOT IN ('deleting','deleted')
		AND quarantine_until IS NULL AND ip IS NOT NULL`)
	if err != nil {
		http.Error(w, "db", http.StatusInternalServerError)
		return
	}
	ips, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		http.Error(w, "db", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/plain")
	io.WriteString(w, prefixes64(ips))
}

// prefixes64 keeps only IPv6 /64s, normalized and deduplicated, one per line.
func prefixes64(ips []string) string {
	var out []string
	for _, ip := range ips {
		p, err := netip.ParsePrefix(ip)
		if err != nil || !p.Addr().Is6() || p.Addr().Is4In6() || p.Bits() != 64 {
			continue
		}
		out = append(out, p.Masked().String()+"\n")
	}
	slices.Sort(out)
	return strings.Join(slices.Compact(out), "")
}

var userID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

// discard deletes a learner's saved lab so the next one starts fresh. Refused
// while an environment is active: its release would archive over the reset.
func (s *Server) discard(w http.ResponseWriter, r *http.Request) {
	var q struct {
		User string `json:"user_id"`
	}
	if json.NewDecoder(r.Body).Decode(&q) != nil || !userID.MatchString(q.User) {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	var busy bool
	if err := s.cfg.DB.QueryRow(r.Context(), `SELECT EXISTS (SELECT 1 FROM environment WHERE user_id = $1
		AND state IN ('requested','provisioning','ready','stopping'))`, q.User).Scan(&busy); err != nil {
		http.Error(w, "database error", http.StatusInternalServerError)
		return
	}
	if busy {
		http.Error(w, "environment active", http.StatusConflict)
		return
	}
	if s.cfg.S3 != nil {
		if err := s.cfg.S3.RemoveObject(r.Context(), s.cfg.Bucket, "state/"+q.User+".tar.gz", minio.RemoveObjectOptions{}); err != nil {
			http.Error(w, "storage error", http.StatusBadGateway)
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

// evidenceDays is how long a quarantined VM's archive stays (docs/runbooks/abuse.md).
const evidenceDays = 90

// PruneArchives deletes saved labs whose account is gone, and evidence older
// than evidenceDays. Accounts are deleted in the web app, which has no S3 client.
func (s *Server) PruneArchives(ctx context.Context) (int, error) {
	if s.cfg.S3 == nil {
		return 0, nil
	}
	n := 0
	for obj := range s.cfg.S3.ListObjects(ctx, s.cfg.Bucket, minio.ListObjectsOptions{Prefix: "evidence/"}) {
		if obj.Err != nil {
			return n, obj.Err
		}
		if time.Since(obj.LastModified) < evidenceDays*24*time.Hour {
			continue
		}
		if err := s.cfg.S3.RemoveObject(ctx, s.cfg.Bucket, obj.Key, minio.RemoveObjectOptions{}); err != nil {
			return n, err
		}
		n++
	}
	var gone []string
	kept := 0
	for obj := range s.cfg.S3.ListObjects(ctx, s.cfg.Bucket, minio.ListObjectsOptions{Prefix: "state/"}) {
		if obj.Err != nil {
			return n, obj.Err
		}
		user := strings.TrimSuffix(strings.TrimPrefix(obj.Key, "state/"), ".tar.gz")
		var exists bool
		if err := s.cfg.DB.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM "user" WHERE id = $1)`, user).Scan(&exists); err != nil {
			return n, err
		}
		if exists {
			kept++
		} else {
			gone = append(gone, obj.Key)
		}
	}
	// The floor: accounts go one at a time. When most saved labs have no account,
	// this is the wrong database or an empty one (a new node before its restore),
	// and a deleted saved lab does not come back. Most, not all: one lab saved
	// against the wrong database must not open the door for the rest.
	if len(gone) >= 2 && len(gone) > kept {
		return n, fmt.Errorf("refused: %d of %d saved labs have no account in this database, none deleted", len(gone), len(gone)+kept)
	}
	for _, key := range gone {
		if err := s.cfg.S3.RemoveObject(ctx, s.cfg.Bucket, key, minio.RemoveObjectOptions{}); err != nil {
			return n, err
		}
		n++
	}
	return n, nil
}
