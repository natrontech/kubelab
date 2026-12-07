package driver

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestCheckHetzner(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		page := `,"meta":{"pagination":{"page":1,"per_page":50,"last_page":1,"total_entries":1}}}`
		switch r.URL.Path + "?" + r.URL.Query().Get("name") {
		case "/server_types?cpx12":
			io.WriteString(w, `{"server_types":[{"id":1,"name":"cpx12","locations":[{"id":1,"name":"fsn1","available":true}]}]`+page)
		case "/server_types?cpx22":
			io.WriteString(w, `{"server_types":[{"id":2,"name":"cpx22","locations":[{"id":1,"name":"fsn1","available":true,
				"deprecation":{"announced":"2026-11-01T00:00:00Z","unavailable_after":"2027-02-01T00:00:00Z"}}]}]`+page)
		case "/server_types?cpx32":
			io.WriteString(w, `{"server_types":[{"id":3,"name":"cpx32","locations":[{"id":2,"name":"nbg1","available":true}]}]`+page)
		case "/server_types?gone":
			io.WriteString(w, `{"server_types":[]`+page)
		case "/images/100?":
			io.WriteString(w, `{"image":{"id":100,"type":"snapshot","status":"available","created":"`+time.Now().Format(time.RFC3339)+`"}}`)
		case "/images/102?":
			io.WriteString(w, `{"image":{"id":102,"type":"snapshot","status":"available","created":"2026-10-01T09:00:00Z",
				"labels":{"kubelab/version":"26.10.1"}}}`)
		case "/images/101?":
			w.WriteHeader(http.StatusNotFound)
			io.WriteString(w, `{"error":{"code":"not_found","message":"image not found"}}`)
		default:
			t.Errorf("unexpected %s %s", r.Method, r.URL)
			w.WriteHeader(http.StatusNotImplemented)
		}
	}))
	defer srv.Close()

	cfg := map[string]string{"token": "t", "endpoint": srv.URL, "image": "100", "types": "small=cpx12, ,"}
	if p, err := CheckHetzner(context.Background(), cfg); err != nil || len(p) != 0 {
		t.Fatalf("healthy setup: %v, %v", p, err)
	}
	cfg["types"], cfg["image"] = "small=cpx12,medium=cpx22,large=cpx32,huge=gone", "101"
	p, err := CheckHetzner(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	want := "size huge: server type gone no longer exists|" +
		"size large: server type cpx32 is not available in fsn1|" +
		"size medium: server type cpx22 is deprecated in fsn1, unavailable after 2027-02-01|" +
		"snapshot 101 no longer exists"
	if got := strings.Join(p, "|"); got != want {
		t.Errorf("problems\n got %s\nwant %s", got, want)
	}
	cfg["types"], cfg["image"] = "small=cpx12", "102"
	p, err = CheckHetzner(context.Background(), cfg)
	want = "snapshot 102 (kubelab/version 26.10.1) was built on 2026-10-01, more than 30 days ago: " +
		"learner VMs miss the Debian fixes since then. The next release rebuilds it."
	if err != nil || strings.Join(p, "|") != want {
		t.Errorf("old snapshot: %v, %v", p, err)
	}
}
