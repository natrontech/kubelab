// Package meter counts what learner VMs ask of the egress layer (ADR 0021),
// per /64, for the last 15 minutes. It runs as `lab meter` in the egress pod.
// nginx sends one syslog line per proxied connection or HTTP request, CoreDNS
// sends every refused lookup as dnstap, both over loopback. The orchestrator
// reads one VM's counts at a time over HTTP.
//
// Everything here comes from learner VMs. Memory is fixed: at most maxVMs
// prefixes of fixed size, and distinct names are counted by hash. Refused
// names stay in memory, the last keep per prefix for the proxy and as many
// for the resolver, and leave the meter only when the orchestrator asks for
// a flag's evidence. No name is logged.
//
// The meter never slows egress down: nginx logs over UDP, and CoreDNS drops
// dnstap messages while the meter is away.
package meter

import (
	"bufio"
	"bytes"
	"cmp"
	"context"
	"crypto/subtle"
	"encoding/binary"
	"encoding/json"
	"errors"
	"hash/maphash"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"os"
	"slices"
	"strconv"
	"sync"
	"time"

	"golang.org/x/net/dns/dnsmessage"
	"google.golang.org/protobuf/encoding/protowire"
)

const (
	Window   = 15       // minutes
	maxVMs   = 1024     // prefixes; the egress set admits only our VMs
	setSize  = 64       // distinct names counted per set and prefix
	keep     = 8        // refused names kept as evidence per prefix, for the proxy and the resolver each
	nameLen  = 100      // longer names are cut
	maxFrame = 72 << 10 // a DNS query over TCP is up to 64 KiB
)

// Counts is what one VM did through the egress layer since its lab started,
// within the window. Denied and Refused are set only when asked for.
type Counts struct {
	Out          uint64   `json:"out"`               // bytes the VM sent through the proxy
	In           uint64   `json:"in"`                // bytes it received through the proxy
	Requests     int      `json:"requests"`          // proxied connections and HTTP requests
	ProxyDenied  int      `json:"proxyDenied"`       // to names not on the allowlist
	Internal     int      `json:"internal"`          // of those, to IP literals or internal names
	DNSRefused   int      `json:"dnsRefused"`        // lookups the resolver refused
	Destinations int      `json:"destinations"`      // distinct allowed names, at most 64
	RefusedNames int      `json:"refusedNames"`      // distinct refused names, at most 64
	Denied       []string `json:"denied,omitempty"`  // last names the proxy refused
	Refused      []string `json:"refused,omitempty"` // last names the resolver refused
}

type bucket struct {
	min                                    int64
	out, in                                uint64
	requests, proxyDenied, internal, dnsNo int
}

type seen struct {
	h   uint64
	min int64
}

// set counts distinct names by hash. When full, the oldest entry goes, so the
// count saturates at setSize.
type set [setSize]seen

// add records h at minute now and reports whether it was new.
func (s *set) add(h uint64, now int64) bool {
	oldest := 0
	for i := range s {
		if s[i].h == h && s[i].min != 0 {
			s[i].min = now
			return false
		}
		if s[i].min < s[oldest].min {
			oldest = i
		}
	}
	s[oldest] = seen{h, now}
	return true
}

func (s *set) count(from int64) (n int) {
	for _, e := range s {
		if e.min >= from {
			n++
		}
	}
	return n
}

type name struct {
	s   string
	min int64
}

type vm struct {
	b               [Window]bucket
	dest, refused   set
	denied, lookups [keep]name // evidence: DNS refusals cannot push out what the proxy refused
	last            int64
}

// note keeps n in r as last seen now. A full list loses the name seen least
// recently.
func note(r *[keep]name, n []byte, now int64) {
	old := 0
	for i := range r {
		if r[i].s == string(n) {
			r[i].min = now
			return
		}
		if r[i].min < r[old].min {
			old = i
		}
	}
	r[old] = name{string(n), now}
}

func (v *vm) at(now int64) *bucket {
	b := &v.b[now%Window]
	if b.min != now {
		*b = bucket{min: now}
	}
	v.last = now
	return b
}

type Meter struct {
	mu      sync.Mutex
	vms     map[netip.Prefix]*vm
	seed    maphash.Seed
	evicted int64
	dropped uint64
	now     func() time.Time
}

func New() *Meter {
	return &Meter{vms: map[netip.Prefix]*vm{}, seed: maphash.MakeSeed(), now: time.Now}
}

const (
	allowed = iota
	denied  // by the proxy
	refused // by the resolver
)

func (m *Meter) add(src netip.Addr, n []byte, kind int, out, in uint64) {
	p, ok := prefixOf(src)
	if !ok {
		return
	}
	var low [nameLen]byte
	n = lower(low[:], n)
	if kind == refused && platform(n) {
		return
	}
	h := maphash.Bytes(m.seed, n)
	now := m.now().Unix() / 60
	m.mu.Lock()
	defer m.mu.Unlock()
	v := m.vms[p]
	if v == nil {
		if len(m.vms) >= maxVMs && !m.evict(now) {
			m.dropped++
			return
		}
		v = &vm{}
		m.vms[p] = v
	}
	b := v.at(now)
	switch kind {
	case allowed:
		b.requests++
		b.out += out
		b.in += in
		if len(n) > 0 {
			v.dest.add(h, now)
		}
		return
	case denied:
		b.requests++
		b.proxyDenied++
		b.out += out
		b.in += in
		if len(n) > 0 && internal(n) {
			b.internal++
		}
	case refused:
		b.dnsNo++
	}
	if len(n) == 0 {
		return
	}
	v.refused.add(h, now)
	if kind == denied {
		note(&v.denied, n, now)
	} else {
		note(&v.lookups, n, now)
	}
}

// evict drops prefixes quiet for a whole window, at most once a minute.
func (m *Meter) evict(now int64) bool {
	if m.evicted == now {
		return false
	}
	m.evicted = now
	for p, v := range m.vms {
		if v.last <= now-Window {
			delete(m.vms, p)
		}
	}
	return len(m.vms) < maxVMs
}

// Counts sums what p did since since, within the window. Only whole minutes
// after since count: the minute a lab starts may still hold the previous
// learner on the same /64.
func (m *Meter) Counts(p netip.Prefix, since time.Time, names bool) Counts {
	now := m.now().Unix() / 60
	from := max((since.Unix()+59)/60, now-Window+1)
	m.mu.Lock()
	defer m.mu.Unlock()
	v := m.vms[p.Masked()]
	if v == nil {
		return Counts{}
	}
	var c Counts
	for _, b := range v.b {
		if b.min >= from && b.min <= now {
			c.Out += b.out
			c.In += b.in
			c.Requests += b.requests
			c.ProxyDenied += b.proxyDenied
			c.Internal += b.internal
			c.DNSRefused += b.dnsNo
		}
	}
	c.Destinations = v.dest.count(from)
	c.RefusedNames = v.refused.count(from)
	if names {
		c.Denied, c.Refused = recent(&v.denied, from), recent(&v.lookups, from)
	}
	return c
}

func recent(r *[keep]name, from int64) (s []string) {
	for _, n := range r {
		if n.s != "" && n.min >= from {
			s = append(s, n.s)
		}
	}
	slices.Sort(s)
	return s
}

// prefixOf is the /64 of an IPv6 address, the address itself for IPv4
// (local tests).
func prefixOf(a netip.Addr) (netip.Prefix, bool) {
	a = a.Unmap().WithZone("")
	bits := 64
	if a.Is4() {
		bits = 32
	}
	p, err := a.Prefix(bits)
	return p, err == nil
}

// lower copies n into dst, lowercased, cut to dst's length, without a
// trailing dot. Bytes outside printable ASCII become '?': names are shown to
// admins and stored as text.
func lower(dst, n []byte) []byte {
	n = bytes.TrimSuffix(n, []byte("."))
	k := copy(dst, n)
	for i, c := range dst[:k] {
		switch {
		case 'A' <= c && c <= 'Z':
			dst[i] = c + 'a' - 'A'
		case c < 0x20 || c > 0x7e:
			dst[i] = '?'
		}
	}
	return dst[:k]
}

// platform reports a name that lab VMs from older snapshots look up by
// themselves, hundreds of times in 15 minutes: the provider's NTP server
// and Traefik's version check (ADR 0021). Their refused lookups do not
// count. Exact names only: a name under them still counts, and so does a
// proxy request.
func platform(n []byte) bool {
	switch string(n) {
	case "ntp.hetzner.com", "update.traefik.io":
		return true
	}
	return false
}

var suffixes = [][]byte{[]byte(".local"), []byte(".localhost"), []byte(".localdomain"), []byte(".internal"),
	[]byte(".svc"), []byte(".lan"), []byte(".arpa")}

// internal reports a name a VM can only mean to reach our side or a private
// network: an IP literal, a single label, or a suffix used inside clusters and
// private networks. Only proxy requests count: a resolver that answers no such
// name never sends a VM there by itself.
func internal(n []byte) bool {
	if bytes.IndexByte(n, ':') >= 0 || bytes.IndexByte(n, '.') < 0 {
		return true // an IPv6 literal or a single label
	}
	if _, err := netip.ParseAddr(string(n)); err == nil {
		return true
	}
	for _, s := range suffixes {
		if bytes.HasSuffix(n, s) {
			return true
		}
	}
	return false
}

var marker = []byte("kubelab-meter ")

// line reads one syslog datagram from nginx (deploy/egress/render.sh, log_format meter):
//
//	tls  <address> <listed> <bytes from the VM> <bytes to the VM> <SNI>
//	http <address> <listed> <request length> <bytes to the VM> <Host>
//
// listed is 1 for a name on the allowlist. The name comes last: it is the one
// field a VM chooses, and it may hold spaces.
func (m *Meter) line(b []byte) {
	i := bytes.Index(b, marker)
	if i < 0 {
		return
	}
	b = bytes.TrimRight(b[i+len(marker):], "\r\n")
	var f [5][]byte
	for k := range f {
		j := bytes.IndexByte(b, ' ')
		if j < 0 {
			return
		}
		f[k], b = b[:j], b[j+1:]
	}
	if string(b) == "-" {
		b = nil
	}
	addr, err := netip.ParseAddr(string(f[1]))
	if err != nil {
		return
	}
	if string(f[0]) != "tls" && string(f[0]) != "http" {
		return
	}
	kind := allowed
	if string(f[2]) != "1" {
		kind = denied
	}
	m.add(addr, b, kind, num(f[3]), num(f[4]))
}

// read counts one syslog line and survives a panic: lines come from learner
// VMs, and while this container restarts the egress pod is not ready.
func (m *Meter) read(b []byte) {
	defer survive()
	m.line(b)
}

func survive() {
	if r := recover(); r != nil {
		slog.Error("meter: input dropped", "panic", r)
	}
}

func num(b []byte) (n uint64) {
	for _, c := range b {
		if c < '0' || c > '9' || n > 1<<50 {
			return n
		}
		n = n*10 + uint64(c-'0')
	}
	return n
}

// Frame Streams control frames (bidirectional, as CoreDNS's dnstap speaks it).
const (
	fsAccept = 1
	fsStop   = 3
	fsReady  = 4
	fsFinish = 5
)

var (
	accept = func() []byte {
		ct := "protobuf:dnstap.Dnstap"
		b := binary.BigEndian.AppendUint32(nil, 0)
		b = binary.BigEndian.AppendUint32(b, uint32(12+len(ct)))
		b = binary.BigEndian.AppendUint32(b, fsAccept)
		b = binary.BigEndian.AppendUint32(b, 1) // CONTENT_TYPE
		b = binary.BigEndian.AppendUint32(b, uint32(len(ct)))
		return append(b, ct...)
	}()
	finish   = []byte{0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0, fsFinish}
	errFrame = errors.New("dnstap: frame too large")
)

// dnstap reads one CoreDNS connection: READY, ACCEPT, START, data frames,
// STOP, FINISH. Each data frame is one dnstap message.
func (m *Meter) dnstap(c io.ReadWriter) error {
	r := bufio.NewReader(c)
	var hdr [4]byte
	buf := make([]byte, maxFrame)
	for {
		if _, err := io.ReadFull(r, hdr[:]); err != nil {
			return err
		}
		n := binary.BigEndian.Uint32(hdr[:])
		if n == 0 { // a control frame follows
			if _, err := io.ReadFull(r, hdr[:]); err != nil {
				return err
			}
			if n = binary.BigEndian.Uint32(hdr[:]); n < 4 || n > 512 {
				return errFrame
			}
			if _, err := io.ReadFull(r, buf[:n]); err != nil {
				return err
			}
			switch binary.BigEndian.Uint32(buf) {
			case fsReady:
				if _, err := c.Write(accept); err != nil {
					return err
				}
			case fsStop:
				_, err := c.Write(finish)
				return err
			}
			continue
		}
		if n > maxFrame {
			return errFrame
		}
		if _, err := io.ReadFull(r, buf[:n]); err != nil {
			return err
		}
		m.frame(buf[:n])
	}
}

// frame reads a dnstap message (Dnstap.message = 14; Message.type = 1,
// query_address = 4, query_message = 10) and counts a client query.
func (m *Meter) frame(b []byte) {
	msg, ok := field(b, 14)
	if !ok {
		return
	}
	if t, _ := varint(msg, 1); t != 5 { // CLIENT_QUERY
		return
	}
	a, _ := field(msg, 4)
	q, _ := field(msg, 10)
	addr, ok := netip.AddrFromSlice(a)
	if !ok {
		return
	}
	var p dnsmessage.Parser
	if _, err := p.Start(q); err != nil {
		return
	}
	qq, err := p.Question()
	if err != nil {
		return
	}
	m.add(addr, qq.Name.Data[:qq.Name.Length], refused, 0, 0)
}

func field(b []byte, num protowire.Number) ([]byte, bool) {
	for len(b) > 0 {
		n, t, l := protowire.ConsumeTag(b)
		if l < 0 {
			return nil, false
		}
		b = b[l:]
		if n == num && t == protowire.BytesType {
			v, l := protowire.ConsumeBytes(b)
			return v, l >= 0
		}
		if l = protowire.ConsumeFieldValue(n, t, b); l < 0 {
			return nil, false
		}
		b = b[l:]
	}
	return nil, false
}

func varint(b []byte, num protowire.Number) (uint64, bool) {
	for len(b) > 0 {
		n, t, l := protowire.ConsumeTag(b)
		if l < 0 {
			return 0, false
		}
		b = b[l:]
		if n == num && t == protowire.VarintType {
			v, l := protowire.ConsumeVarint(b)
			return v, l >= 0
		}
		if l = protowire.ConsumeFieldValue(n, t, b); l < 0 {
			return 0, false
		}
		b = b[l:]
	}
	return 0, false
}

// Handler serves GET /vm?prefix=<IPv6 /64>&since=<unix seconds>[&names=1]
// to the orchestrator only, with token as bearer: one VM's counts since its
// lab started, and with names=1 its last refused names. Counts only
// otherwise: names are evidence, kept only on a flag. Every pod in the
// cluster reaches this port, and k3s enforces no IPv6 NetworkPolicy.
func (m *Meter) Handler(token string) http.Handler {
	mux := http.NewServeMux()
	want := []byte("Bearer " + token)
	mux.HandleFunc("GET /vm", func(w http.ResponseWriter, r *http.Request) {
		if token == "" {
			http.Error(w, "LAB_METER_TOKEN is not set", http.StatusServiceUnavailable)
			return
		}
		if subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), want) != 1 {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		q := r.URL.Query()
		p, err := netip.ParsePrefix(q.Get("prefix"))
		since, err2 := strconv.ParseInt(q.Get("since"), 10, 64)
		if err != nil || err2 != nil {
			http.Error(w, "want prefix and since", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(m.Counts(p, time.Unix(since, 0), q.Get("names") == "1"))
	})
	return mux
}

// Main runs the meter with its settings from the environment. It lives here,
// not in main.go, so the meter image tag follows every change to it (deploy/platform.sh).
func Main(ctx context.Context) error {
	return New().Run(ctx, cmp.Or(os.Getenv("LAB_METER_SYSLOG"), "127.0.0.1:5514"),
		cmp.Or(os.Getenv("LAB_METER_DNSTAP"), "127.0.0.1:6000"), cmp.Or(os.Getenv("LAB_METER_ADDR"), ":9180"),
		os.Getenv("LAB_METER_TOKEN"))
}

// Run listens for nginx on syslogAddr (UDP), CoreDNS on dnstapAddr (TCP) and
// the orchestrator on httpAddr, until ctx ends.
func (m *Meter) Run(ctx context.Context, syslogAddr, dnstapAddr, httpAddr, token string) error {
	pc, err := net.ListenPacket("udp", syslogAddr)
	if err != nil {
		return err
	}
	ln, err := net.Listen("tcp", dnstapAddr)
	if err != nil {
		pc.Close()
		return err
	}
	srv := &http.Server{Addr: httpAddr, Handler: m.Handler(token), ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout: 10 * time.Second, IdleTimeout: time.Minute, MaxHeaderBytes: 8 << 10}
	go func() {
		<-ctx.Done()
		pc.Close()
		ln.Close()
		srv.Close()
	}()
	go func() { // a full table leaves new VMs uncounted: say so
		t := time.NewTicker(time.Minute)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
			}
			m.mu.Lock()
			d := m.dropped
			m.dropped = 0
			m.mu.Unlock()
			if d > 0 {
				slog.Warn("meter: table full, lines dropped", "lines", d)
			}
		}
	}()
	go func() {
		buf := make([]byte, 2048)
		for {
			n, _, err := pc.ReadFrom(buf)
			if err != nil {
				return
			}
			m.read(buf[:n])
		}
	}()
	go func() {
		slots := make(chan struct{}, 4) // CoreDNS holds one; a restart may overlap
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			select {
			case slots <- struct{}{}:
				go func() {
					defer func() { c.Close(); <-slots }()
					defer survive()
					m.dnstap(c)
				}()
			default:
				c.Close()
			}
		}
	}()
	if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return ctx.Err()
}
