package token

import (
	"testing"
	"time"
)

func TestRoundTrip(t *testing.T) {
	s := []byte("secret")
	now := time.Unix(1_800_000_000, 0)
	tok := Sign(s, "env1", "user1", now.Add(time.Minute))
	env, user, err := Verify(s, tok, now)
	if err != nil || env != "env1" || user != "user1" {
		t.Fatalf("got %q %q %v", env, user, err)
	}
	if _, _, err := Verify(s, tok, now.Add(2*time.Minute)); err == nil {
		t.Fatal("expired token accepted")
	}
	if _, _, err := Verify([]byte("other"), tok, now); err == nil {
		t.Fatal("wrong secret accepted")
	}
	if _, _, err := Verify(s, tok[:len(tok)-2]+"AA", now); err == nil {
		t.Fatal("tampered signature accepted")
	}
}

// Same vector as apps/web/src/lib/server/token.test.ts.
func TestCrossLanguageVector(t *testing.T) {
	got := Sign([]byte("test-secret"), "e", "u", time.Unix(2000000000, 0))
	const want = "djE6ZTp1OjIwMDAwMDAwMDA.S4rDlYjt6_Yz42fozj9iRyxDoN0OByHZ7Ga8QCj7Fa8"
	if got != want {
		t.Fatalf("vector changed: %s", got)
	}
}
