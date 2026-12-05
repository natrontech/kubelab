package main

import (
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func get(t *testing.T, srv *httptest.Server, path string) (int, string) {
	t.Helper()
	r, err := srv.Client().Get(srv.URL + path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(r.Body)
	return r.StatusCode, string(b)
}

func TestDemo(t *testing.T) {
	unready := filepath.Join(t.TempDir(), "unready")
	srv := httptest.NewServer(handler("2", "hi there", time.Now().Add(-time.Second), unready))
	defer srv.Close()

	if code, body := get(t, srv, "/"); code != 200 || !strings.HasPrefix(body, "kubelab-demo 2 on ") || !strings.HasSuffix(body, "\nhi there\n") {
		t.Fatalf("/ = %d %q", code, body)
	}
	if code, _ := get(t, srv, "/healthz"); code != 200 {
		t.Fatalf("/healthz = %d", code)
	}
	if code, _ := get(t, srv, "/readyz"); code != 200 {
		t.Fatalf("/readyz = %d, want 200", code)
	}
	if err := os.WriteFile(unready, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if code, _ := get(t, srv, "/readyz"); code != 503 {
		t.Fatalf("/readyz with %s = %d, want 503", unready, code)
	}
	if code, _ := get(t, srv, "/nope"); code != 404 {
		t.Fatalf("/nope = %d, want 404", code)
	}

	late := httptest.NewServer(handler("1", "", time.Now().Add(time.Hour), unready+"-none"))
	defer late.Close()
	if code, _ := get(t, late, "/readyz"); code != 503 {
		t.Fatalf("/readyz before READY_DELAY = %d, want 503", code)
	}
}
