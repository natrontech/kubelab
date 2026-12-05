package gateway

import "testing"

func TestAddrIn(t *testing.T) {
	for _, c := range []struct {
		addr, ip string
		want     bool
	}{
		{"2001:db8:1:2::1", "2001:db8:1:2::/64", true},
		{"2001:db8:1:2:abcd:ef::9", "2001:db8:1:2::/64", true},
		{"2001:db8:1:3::1", "2001:db8:1:2::/64", false},
		{"203.0.113.7", "203.0.113.7", true},
		{"::ffff:203.0.113.7", "203.0.113.7", true},
		{"203.0.113.8", "203.0.113.7", false},
		{"203.0.113.7", "", false},
		{"", "2001:db8:1:2::/64", false},
		{"not-an-ip", "2001:db8:1:2::/64", false},
		{"2001:db8:1:2::1", "::/0", false},
		{"2001:db8:1:2::1", "2001:db8::/32", false},
		{"203.0.113.7", "0.0.0.0/0", false},
		{"203.0.113.7", "203.0.113.0/24", false},
	} {
		if got := addrIn(c.addr, c.ip); got != c.want {
			t.Errorf("addrIn(%q, %q) = %v, want %v", c.addr, c.ip, got, c.want)
		}
	}
}

func TestPrefixes64(t *testing.T) {
	got := prefixes64([]string{"2001:db8:1:2::/64", "203.0.113.7", "2001:db8::/32", "::/0", "::ffff:203.0.113.0/120",
		"2001:db8:1:2:0:0:0:0/64", "2001:db8:0:1::5/64", "junk", "2001:db8:1:2::/64\n0.0.0.0/0"})
	if want := "2001:db8:0:1::/64\n2001:db8:1:2::/64\n"; got != want {
		t.Errorf("prefixes64 = %q, want %q", got, want)
	}
}
