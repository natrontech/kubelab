// Package token signs and verifies short-lived terminal tokens.
// Format: base64url("v1:<env>:<user>:<unix exp>") + "." + base64url(HMAC-SHA256).
// The web app mints them with the same secret (apps/web/src/lib/server/lab.ts).
package token

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"strconv"
	"strings"
	"time"
)

var b64 = base64.RawURLEncoding

func Sign(secret []byte, env, user string, exp time.Time) string {
	p := "v1:" + env + ":" + user + ":" + strconv.FormatInt(exp.Unix(), 10)
	return b64.EncodeToString([]byte(p)) + "." + b64.EncodeToString(mac(secret, p))
}

func Verify(secret []byte, tok string, now time.Time) (env, user string, err error) {
	bad := errors.New("invalid token")
	p64, s64, ok := strings.Cut(tok, ".")
	if !ok {
		return "", "", bad
	}
	p, err1 := b64.DecodeString(p64)
	s, err2 := b64.DecodeString(s64)
	if err1 != nil || err2 != nil || !hmac.Equal(s, mac(secret, string(p))) {
		return "", "", bad
	}
	f := strings.Split(string(p), ":")
	if len(f) != 4 || f[0] != "v1" {
		return "", "", bad
	}
	exp, err := strconv.ParseInt(f[3], 10, 64)
	if err != nil || now.Unix() > exp {
		return "", "", errors.New("token expired")
	}
	return f[1], f[2], nil
}

func mac(secret []byte, p string) []byte {
	h := hmac.New(sha256.New, secret)
	h.Write([]byte(p))
	return h.Sum(nil)
}

// Random returns a random hex string with n bytes of entropy.
func Random(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// Hash is how keys are stored in the database.
func Hash(s string) string {
	h := sha256.Sum256([]byte(s))
	return hex.EncodeToString(h[:])
}
