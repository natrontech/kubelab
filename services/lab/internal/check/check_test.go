package check

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func fakeKubectl(t *testing.T, objects map[string]string) {
	t.Helper()
	old := Kubectl
	Kubectl = func(_ context.Context, args ...string) ([]byte, error) {
		key := strings.Join(args, " ")
		if o, ok := objects[key]; ok {
			return []byte(o), nil
		}
		return nil, errors.New(`Error from server (NotFound): deployments.apps "x" not found`)
	}
	t.Cleanup(func() { Kubectl = old })
}

func TestK8sWithParamsAndFailMessage(t *testing.T) {
	fakeKubectl(t, map[string]string{
		"get Deployment -o json shop -n app": `{"kind":"Deployment","status":{"readyReplicas":2}}`,
	})
	spec := Spec{Params: map[string]any{"replicas": 3}, Checks: []Check{{
		ID:     "replicas",
		K8s:    &K8s{Kind: "Deployment", Name: "shop", Namespace: "app"},
		Expect: "object.?status.?readyReplicas.orValue(0) == params.replicas",
		Fail:   "shop has {{object.status.readyReplicas}} ready replicas",
	}, {
		ID:  "missing",
		K8s: &K8s{Kind: "Deployment", Name: "blog", Namespace: "app"},
	}}}
	res, err := Eval(context.Background(), spec)
	if err != nil {
		t.Fatal(err)
	}
	if res[0].Passed || res[0].Message != "shop has 2 ready replicas" {
		t.Fatalf("replicas: %+v", res[0])
	}
	if res[1].Passed || res[1].Values["exists"] != false {
		t.Fatalf("missing: %+v", res[1])
	}
	spec.Params["replicas"] = 2
	if res, _ := Eval(context.Background(), spec); !res[0].Passed {
		t.Fatalf("whole JSON numbers compare as ints: %+v", res[0])
	}
}

func TestFileCommandScript(t *testing.T) {
	p := filepath.Join(t.TempDir(), "motd")
	os.WriteFile(p, []byte("hello kubelab\n"), 0o640)
	res, err := Eval(context.Background(), Spec{Checks: []Check{
		{ID: "file", File: &File{Path: p}, Expect: `exists && content.contains("kubelab") && mode == 416`},
		{ID: "cmd", Command: &Command{Run: "echo 3"}, Expect: `exit == 0 && stdout.trim() == "3"`},
		{ID: "script", Script: "echo nope >&2; exit 1"},
		{ID: "nofile", File: &File{Path: p + ".x"}, Fail: "{{nothing.here}} missing"},
	}})
	if err != nil {
		t.Fatal(err)
	}
	if !res[0].Passed || !res[1].Passed {
		t.Fatalf("file or command: %+v %+v", res[0], res[1])
	}
	if res[2].Passed || res[2].Message != "nope" {
		t.Fatalf("script: %+v", res[2])
	}
	if res[3].Passed || res[3].Message != "none missing" {
		t.Fatalf("nofile: %+v", res[3])
	}
}

func TestBadExpressionFailsTheSpec(t *testing.T) {
	_, err := Eval(context.Background(), Spec{Checks: []Check{{ID: "x", Command: &Command{Run: "true"}, Expect: "exit =="}}})
	if err == nil {
		t.Fatal("want a compile error")
	}
}

func TestWaitPollsUntilWithin(t *testing.T) {
	p := filepath.Join(t.TempDir(), "late")
	go func() { os.WriteFile(p+".tmp", nil, 0o600); os.Rename(p+".tmp", p) }()
	res, err := Eval(context.Background(), Spec{Wait: true, Checks: []Check{
		{ID: "late", File: &File{Path: p}, Within: "5s"},
		{ID: "never", File: &File{Path: p + ".never"}, Within: "1s"},
	}})
	if err != nil {
		t.Fatal(err)
	}
	if !res[0].Passed || res[1].Passed {
		t.Fatalf("%+v", res)
	}
}

func TestRender(t *testing.T) {
	vars := map[string]any{"object": map[string]any{"spec": map[string]any{
		"replicas":   int64(2),
		"containers": []any{map[string]any{"image": "nginx"}},
	}}}
	got := Render("{{object.spec.replicas}} {{object.spec.containers.0.image}} {{object.spec.containers.1.image}} {{nope}}", vars)
	if got != "2 nginx none none" {
		t.Fatalf("Render = %q", got)
	}
}

func TestRunWaitDelay(t *testing.T) {
	start := time.Now()
	v := run(context.Background(), "sleep 60 & echo started")
	if time.Since(start) > 10*time.Second {
		t.Fatalf("run waited %s for a background child", time.Since(start))
	}
	if v["exit"] != int64(0) || !strings.Contains(v["stdout"].(string), "started") {
		t.Fatalf("exit = %v, stdout = %q", v["exit"], v["stdout"])
	}
}

func TestHTTPHostHeader(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(r.Host))
	}))
	defer srv.Close()
	res, err := Eval(context.Background(), Spec{Checks: []Check{
		{ID: "host", HTTP: &HTTP{URL: srv.URL, Host: "shop.kubelab.test"}, Expect: `status == 200 && body == "shop.kubelab.test"`},
	}})
	if err != nil || !res[0].Passed {
		t.Fatalf("%+v %v", res, err)
	}
}
