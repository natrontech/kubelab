package proto

import "testing"

func TestText(t *testing.T) {
	for s, want := range map[string]bool{
		"a: b\n\tc\r\n": true, "<ä & ü>": true, "": true,
		"a\x00b": false, "\x1b[31m": false, "\f": false, "\xff": false,
	} {
		if Text([]byte(s)) != want {
			t.Errorf("Text(%q) = %v", s, !want)
		}
	}
}
