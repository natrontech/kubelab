package gateway

import (
	"fmt"
	"testing"
	"time"
)

func TestLimiter(t *testing.T) {
	l := newLimiter(3, time.Minute)
	t0 := time.Unix(1_800_000_000, 0)
	for i := range 3 {
		if !l.allow("a", t0.Add(time.Duration(i)*time.Second)) {
			t.Fatalf("hit %d refused", i+1)
		}
	}
	if l.allow("a", t0.Add(10*time.Second)) {
		t.Error("4th hit in the window allowed")
	}
	if !l.allow("b", t0.Add(10*time.Second)) {
		t.Error("other key refused")
	}
	if !l.allow("a", t0.Add(time.Minute)) {
		t.Error("new window refused")
	}
}

func TestLimiterBoundsKeys(t *testing.T) {
	l := newLimiter(1, time.Minute)
	t0 := time.Unix(1_800_000_000, 0)
	for i := range maxKeys {
		l.allow(fmt.Sprint(i), t0)
	}
	if !l.allow("new", t0.Add(time.Second)) {
		t.Error("new key refused past maxKeys: the limiter must fail open")
	}
	if len(l.keys) > maxKeys {
		t.Errorf("%d keys kept while all windows are live", len(l.keys))
	}
	swept := l.swept
	if !l.allow("newer", t0.Add(2*time.Second)) || l.swept != swept {
		t.Error("full map: a second new key must pass without another scan")
	}
	if !l.allow("new", t0.Add(2*time.Minute)) {
		t.Error("new key refused after old windows expired")
	}
	if len(l.keys) > maxKeys {
		t.Errorf("%d keys kept", len(l.keys))
	}
}

func TestSourceKey(t *testing.T) {
	for in, want := range map[string]string{
		"2001:db8:1:2::1":      "2001:db8:1:2::/64",
		"2001:db8:1:2:ffff::9": "2001:db8:1:2::/64",
		"::ffff:203.0.113.7":   "203.0.113.7",
		"203.0.113.7":          "203.0.113.7",
		"garbage":              "garbage",
	} {
		if got := sourceKey(in); got != want {
			t.Errorf("sourceKey(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestIsUUID(t *testing.T) {
	for in, want := range map[string]bool{
		"0ca5b94c-81b1-4ccd-b4b2-0edfae9c3c3e":  true,
		"0CA5B94C-81B1-4CCD-B4B2-0EDFAE9C3C3E":  true,
		"0ca5b94c-81b1-4ccd-b4b2-0edfae9c3c3":   false,
		"0ca5b94c-81b1-4ccd-b4b2-0edfae9c3c3e0": false,
		"0ca5b94c+81b1-4ccd-b4b2-0edfae9c3c3e":  false,
		"0ca5b94c-81b1-4ccd-b4b2-0edfae9c3c3g":  false,
		"":                                      false,
	} {
		if isUUID(in) != want {
			t.Errorf("isUUID(%q) = %v", in, !want)
		}
	}
}
