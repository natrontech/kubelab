package meter

import (
	"encoding/binary"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"slices"
	"testing"
	"time"

	"golang.org/x/net/dns/dnsmessage"
	"google.golang.org/protobuf/encoding/protowire"
)

var vm1 = netip.MustParsePrefix("2001:db8:1:2::/64")

func clock(m *Meter) *time.Time {
	t := time.Unix(1_800_000_000, 0)
	m.now = func() time.Time { return t }
	return &t
}

func TestSyslogLines(t *testing.T) {
	m := New()
	now := clock(m)
	for _, l := range []string{
		"<190>Dec  7 21:00:00 tls: kubelab-meter tls 2001:db8:1:2::5 1 700 9000 github.com",
		"<190>Dec  7 21:00:00 tls: kubelab-meter tls 2001:db8:1:2::5 1 300 1000 GitHub.com",
		"<190>Dec  7 21:00:01 tls: kubelab-meter tls 2001:db8:1:2:aa::1 0 200 0 pool.example.org",
		"<190>Dec  7 21:00:01 tls: kubelab-meter tls 2001:db8:1:2::5 0 100 0 -",
		"<190>Dec  7 21:00:02 http: kubelab-meter http 2001:db8:1:2::5 0 400 120 10.43.0.1",
		"<190>Dec  7 21:00:02 http: kubelab-meter http 2001:db8:1:2::5 0 400 120 a b.example.org",
		"<190>Dec  7 21:00:03 http: kubelab-meter http 2001:db8:1:2::5 1 50 2000 deb.debian.org",
		"<190>Dec  7 21:00:03 http: kubelab-meter http 2001:db8:9:9::5 1 50 2000",   // too few fields
		"<190>Dec  7 21:00:03 http: kubelab-meter http not-an-address 1 50 2000 x",  // ignored
		"<190>Dec  7 21:00:03 http: something else entirely 2001:db8:1:2::5 1 50 2", // no marker
	} {
		m.line([]byte(l))
	}
	got := m.Counts(vm1, time.Time{}, false)
	want := Counts{Out: 700 + 300 + 200 + 100 + 400 + 400 + 50, In: 9000 + 1000 + 120 + 120 + 2000,
		Requests: 7, ProxyDenied: 4, Internal: 1, Destinations: 2, RefusedNames: 3}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Errorf("counts\n got %+v\nwant %+v", got, want)
	}
	got = m.Counts(vm1, time.Time{}, true)
	if w := []string{"10.43.0.1", "a b.example.org", "pool.example.org"}; !slices.Equal(got.Denied, w) || got.Refused != nil {
		t.Errorf("names %q and %q, want %q", got.Denied, got.Refused, w)
	}
	// Names reach admins and Postgres as printable ASCII.
	m.line([]byte("<190>Dec  7 21:00:03 http: kubelab-meter http 2001:db8:7:7::5 0 1 1 Ev\x00il\xff.example"))
	if c := m.Counts(netip.MustParsePrefix("2001:db8:7:7::/64"), time.Time{}, true); !slices.Equal(c.Denied, []string{"ev?il?.example"}) {
		t.Errorf("unprintable name kept as %q", c.Denied)
	}
	if c := m.Counts(netip.MustParsePrefix("2001:db8:9:9::/64"), time.Time{}, true); c.Requests != 0 {
		t.Errorf("a line with a missing field counted: %+v", c)
	}

	// The lab started after these, in the same minute: a new learner on the same /64 starts at zero.
	if c := m.Counts(vm1, now.Add(time.Second), true); c.Requests+c.Destinations+len(c.Denied) != 0 {
		t.Errorf("counts from before the lab started: %+v", c)
	}
	// They age out of the window.
	*now = now.Add(Window * time.Minute)
	if c := m.Counts(vm1, time.Time{}, true); c.Requests+c.Destinations+len(c.Denied) != 0 {
		t.Errorf("counts older than the window: %+v", c)
	}
}

func TestInternal(t *testing.T) {
	for n, want := range map[string]bool{
		"10.43.0.1": true, "[fd00::1]": true, "kubernetes": true, "kubelab-gateway.kubelab.svc": true,
		"db.cluster.local": true, "metadata.google.internal": true, "1.0.0.10.in-addr.arpa": true,
		"github.com": false, "pool.example.org": false, "svc.example.org": false,
	} {
		if internal([]byte(n)) != want {
			t.Errorf("internal(%q) = %v, want %v", n, !want, want)
		}
	}
}

// dnstapQuery is a dnstap CLIENT_QUERY for name from addr, as CoreDNS sends it.
func dnstapQuery(t *testing.T, addr netip.Addr, name string, typ uint64) []byte {
	b := dnsmessage.NewBuilder(nil, dnsmessage.Header{ID: 1, RecursionDesired: true})
	b.StartQuestions()
	b.Question(dnsmessage.Question{Name: dnsmessage.MustNewName(name), Type: dnsmessage.TypeAAAA, Class: dnsmessage.ClassINET})
	q, err := b.Finish()
	if err != nil {
		t.Fatal(err)
	}
	var msg []byte
	msg = protowire.AppendTag(msg, 1, protowire.VarintType)
	msg = protowire.AppendVarint(msg, typ)
	msg = protowire.AppendTag(msg, 4, protowire.BytesType)
	msg = protowire.AppendBytes(msg, addr.AsSlice())
	msg = protowire.AppendTag(msg, 10, protowire.BytesType)
	msg = protowire.AppendBytes(msg, q)
	var d []byte
	d = protowire.AppendTag(d, 15, protowire.VarintType)
	d = protowire.AppendVarint(d, 1) // MESSAGE
	d = protowire.AppendTag(d, 14, protowire.BytesType)
	return protowire.AppendBytes(d, msg)
}

func control(typ uint32) []byte {
	b := binary.BigEndian.AppendUint32(nil, 0)
	b = binary.BigEndian.AppendUint32(b, 4)
	return binary.BigEndian.AppendUint32(b, typ)
}

func TestDnstap(t *testing.T) {
	m := New()
	clock(m)
	client, server := net.Pipe()
	done := make(chan error, 1)
	go func() { done <- m.dnstap(server) }()
	src := netip.MustParseAddr("2001:db8:1:2::5")

	client.Write(control(fsReady))
	got := make([]byte, len(accept))
	if _, err := io.ReadFull(client, got); err != nil || string(got) != string(accept) {
		t.Fatalf("ACCEPT %x, %v", got, err)
	}
	client.Write(control(2)) // START
	for _, f := range [][]byte{
		dnstapQuery(t, src, "Pool.Example.ORG.", 5),
		dnstapQuery(t, src, "pool.example.org.", 5),
		dnstapQuery(t, src, "x.example.org.", 6), // a response: not counted
		{0x01, 0x02, 0x03},                       // garbage: skipped
		make([]byte, 70_000),                     // a large TCP query: skipped, the connection stays
		dnstapQuery(t, src, "c2.example.net.", 5),
	} {
		client.Write(append(binary.BigEndian.AppendUint32(nil, uint32(len(f))), f...))
	}
	client.Write(control(fsStop))
	got = make([]byte, len(finish))
	if _, err := io.ReadFull(client, got); err != nil || string(got) != string(finish) {
		t.Fatalf("FINISH %x, %v", got, err)
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	c := m.Counts(vm1, time.Time{}, true)
	if c.DNSRefused != 3 || c.RefusedNames != 2 || !slices.Equal(c.Refused, []string{"c2.example.net", "pool.example.org"}) {
		t.Errorf("counts %+v", c)
	}

	// An oversized frame ends the connection instead of growing a buffer.
	client, server = net.Pipe()
	go func() { done <- m.dnstap(server) }()
	client.Write(binary.BigEndian.AppendUint32(nil, maxFrame+1))
	if err := <-done; err != errFrame {
		t.Errorf("oversized frame: %v", err)
	}
}

// TestBounded: memory stays fixed however many prefixes and names arrive.
func TestBounded(t *testing.T) {
	m := New()
	now := clock(m)
	for i := range 5000 {
		m.add(netip.AddrFrom16([16]byte{0x20, 0x01, 0x0d, 0xb8, byte(i >> 8), byte(i), 15: 1}), []byte("x.org"), refused, 0, 0)
	}
	if len(m.vms) != maxVMs || m.dropped != 5000-maxVMs {
		t.Errorf("%d prefixes, %d dropped; want %d, %d", len(m.vms), m.dropped, maxVMs, 5000-maxVMs)
	}
	src := netip.MustParseAddr("2001:db8:1:2::5")
	*now = now.Add(Window * time.Minute) // the others go quiet and make room
	long := make([]byte, 300)
	for i := range 10000 {
		copy(long, fmt.Sprintf("n%d.example.org", i))
		m.add(src, long, refused, 0, 0)
	}
	c := m.Counts(vm1, time.Time{}, true)
	if c.DNSRefused != 10000 || c.RefusedNames != setSize || len(c.Refused) != keep || len(c.Refused[0]) != nameLen {
		t.Errorf("refused %d, distinct %d, %d names of %d bytes", c.DNSRefused, c.RefusedNames, len(c.Refused), len(c.Refused[0]))
	}
	if len(m.vms) != 1 {
		t.Errorf("%d prefixes after the window, want 1", len(m.vms))
	}
}

// TestEvidence: refused lookups cannot push out what the proxy refused, and
// a name asked for again stays in the evidence.
func TestEvidence(t *testing.T) {
	m := New()
	now := clock(m)
	src := netip.MustParseAddr("2001:db8:1:2::5")
	m.add(src, []byte("10.43.0.1"), denied, 0, 0)
	m.add(src, []byte("pool.example.org"), refused, 0, 0)
	*now = now.Add(14 * time.Minute)
	m.add(src, []byte("pool.example.org"), refused, 0, 0)
	for i := range 20 {
		m.add(src, fmt.Appendf(nil, "x%d.example", i), refused, 0, 0)
	}
	*now = now.Add(2 * time.Minute)
	c := m.Counts(vm1, time.Time{}, true)
	if c.Denied != nil || c.Internal != 0 {
		t.Errorf("proxy evidence outlived the window: %+v", c)
	}
	m.add(src, []byte("pool.example.org"), refused, 0, 0)
	if c := m.Counts(vm1, time.Time{}, true); !slices.Contains(c.Refused, "pool.example.org") {
		t.Errorf("a repeated name left the evidence: %q", c.Refused)
	}

	m = New()
	clock(m)
	m.add(src, []byte("10.43.0.1"), denied, 0, 0)
	for i := range 20 {
		m.add(src, fmt.Appendf(nil, "x%d.example", i), refused, 0, 0)
	}
	if c := m.Counts(vm1, time.Time{}, true); !slices.Equal(c.Denied, []string{"10.43.0.1"}) || len(c.Refused) != keep {
		t.Errorf("lookups pushed out proxy evidence: %q, %d lookups", c.Denied, len(c.Refused))
	}
}

// TestHandler: only the orchestrator's token reads counts.
func TestHandler(t *testing.T) {
	m := New()
	clock(m)
	for _, tc := range []struct {
		token, auth string
		want        int
	}{
		{"", "Bearer ", http.StatusServiceUnavailable},
		{"s3cret", "", http.StatusUnauthorized},
		{"s3cret", "Bearer wrong", http.StatusUnauthorized},
		{"s3cret", "Bearer s3cret", http.StatusOK},
	} {
		r := httptest.NewRequest("GET", "/vm?prefix=2001:db8:1:2::/64&since=0&names=1", nil)
		if tc.auth != "" {
			r.Header.Set("Authorization", tc.auth)
		}
		w := httptest.NewRecorder()
		m.Handler(tc.token).ServeHTTP(w, r)
		if w.Code != tc.want {
			t.Errorf("token %q, auth %q: %d, want %d", tc.token, tc.auth, w.Code, tc.want)
		}
	}
}

// TestPlatformNames: what the learner image looks up by itself never raises
// dns_refused (300 in 15 minutes). Every other name still counts, also one
// under a platform name, and the proxy still counts a platform name.
func TestPlatformNames(t *testing.T) {
	m := New()
	clock(m)
	src := netip.MustParseAddr("2001:db8:1:2::5")
	for range 400 {
		m.frame(dnstapQuery(t, src, "ntp.hetzner.com.", 5))
		m.frame(dnstapQuery(t, src, "Update.Traefik.IO.", 5))
	}
	m.frame(dnstapQuery(t, src, "x.ntp.hetzner.com.", 5))
	m.frame(dnstapQuery(t, src, "pool.example.org.", 5))
	m.add(src, []byte("update.traefik.io"), denied, 0, 0)
	c := m.Counts(vm1, time.Time{}, true)
	if c.DNSRefused != 2 || c.RefusedNames != 3 || c.ProxyDenied != 1 ||
		!slices.Equal(c.Refused, []string{"pool.example.org", "x.ntp.hetzner.com"}) {
		t.Errorf("counts %+v", c)
	}
}
