package main

import (
	"os"
	"path/filepath"
	"testing"
)

// The tap is a tripwire: missing or broken rules switch it off, they never
// keep the gateway down. The production Secret is optional.
func TestTapRules(t *testing.T) {
	dir := t.TempDir()
	write := func(name, body string) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
		return p
	}
	for _, c := range []struct {
		name, path string
		on         bool
	}{
		{"no path", "", false},
		{"no Secret: an empty mount", filepath.Join(dir, "rules.json"), false},
		{"a directory", dir, false},
		{"no JSON", write("a", "{"), false},
		{"no rules", write("b", "[]"), false},
		{"a pattern RE2 refuses", write("c", `[{"name":"x","match":"(?!a)"}]`), false},
		{"rules", "internal/tap/testdata/rules.json", true},
	} {
		if got := tapRules(c.path) != nil; got != c.on {
			t.Errorf("%s: on %v, want %v", c.name, got, c.on)
		}
	}
}
