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
