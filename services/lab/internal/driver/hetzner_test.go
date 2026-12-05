package driver

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/hetznercloud/hcloud-go/v2/hcloud"
)

// Runs the driver against a fake Hetzner API until a real test project exists.
func TestHetzner(t *testing.T) {
	var created, rebuilt map[string]any
	var selector string
	var waited []string
	fwOwner := "other-installation"
	fwRules, setRules := "[]", 0
	var rules struct {
		Rules []struct {
			Direction      string   `json:"direction"`
			Protocol       string   `json:"protocol"`
			Port           string   `json:"port"`
			DestinationIPs []string `json:"destination_ips"`
			SourceIPs      []string `json:"source_ips"`
		} `json:"rules"`
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/servers":
			body, _ := io.ReadAll(r.Body)
			json.Unmarshal(body, &created)
			io.WriteString(w, `{"server":{"id":42,"name":"kl-vm1","public_net":{"ipv4":null,"ipv6":{"ip":"2001:db8:1:2::/64"}}},
				"action":{"id":1,"status":"running"},"next_actions":[]}`)
		case r.Method == http.MethodPost && r.URL.Path == "/servers/42/actions/rebuild":
			body, _ := io.ReadAll(r.Body)
			json.Unmarshal(body, &rebuilt)
			io.WriteString(w, `{"action":{"id":3,"status":"running"},"root_password":null}`)
		case r.Method == http.MethodGet && r.URL.Path == "/firewalls/200":
			io.WriteString(w, `{"firewall":{"id":200,"name":"labs","labels":{"kubelab/lab-firewall":"`+fwOwner+`"},"rules":`+fwRules+`,"applied_to":[]}}`)
		case r.Method == http.MethodPost && r.URL.Path == "/firewalls/200/actions/set_rules":
			body, _ := io.ReadAll(r.Body)
			json.Unmarshal(body, &rules)
			var raw struct{ Rules json.RawMessage }
			json.Unmarshal(body, &raw)
			fwRules, setRules = string(raw.Rules), setRules+1
			io.WriteString(w, `{"actions":[{"id":5,"status":"running"}]}`)
		case r.Method == http.MethodGet && r.URL.Path == "/actions":
			id := r.URL.Query().Get("id")
			waited = append(waited, id)
			io.WriteString(w, `{"actions":[{"id":`+id+`,"status":"success"}],"meta":{"pagination":{"page":1,"per_page":50,"last_page":1,"total_entries":1}}}`)
		case r.Method == http.MethodDelete && r.URL.Path == "/servers/42":
			io.WriteString(w, `{"action":{"id":2,"status":"running"}}`)
		case r.Method == http.MethodDelete:
			w.WriteHeader(http.StatusNotFound)
			io.WriteString(w, `{"error":{"code":"not_found","message":"server not found"}}`)
		case r.Method == http.MethodGet && r.URL.Path == "/servers":
			selector = r.URL.Query().Get("label_selector")
			io.WriteString(w, `{"servers":[{"id":42,"labels":{"kubelab/vm":"vm1"},"created":"2026-12-04T10:00:00Z"}],
				"meta":{"pagination":{"page":1,"per_page":50,"last_page":1,"total_entries":1}}}`)
		default:
			t.Errorf("unexpected %s %s", r.Method, r.URL)
			w.WriteHeader(http.StatusNotImplemented)
		}
	}))
	defer srv.Close()

	cfg := map[string]string{"token": "t", "owner": "kubelab-test", "image": "100", "firewall": "200",
		"gateway_ip": "2001:db8:aa::1", "egress_ip": "2001:db8:aa::2", "mirror": "mirror.kubelab.test"}
	for _, bad := range []map[string]string{{"gateway_ip": ""}, {"egress_ip": "192.0.2.1"}, {"gateway_ip": "::ffff:192.0.2.1"}, {"egress_ip": "2001:db8:aa::/64"},
		{"mirror": ""}, {"mirror": "mirror.test\"]\n  evil"}} {
		c := maps.Clone(cfg)
		maps.Copy(c, bad)
		if _, err := newHetzner(c); err == nil {
			t.Errorf("newHetzner(%v) must fail: open egress", bad)
		}
	}
	h, err := newHetzner(cfg)
	if err != nil {
		t.Fatal(err)
	}
	h.c = hcloud.NewClient(hcloud.WithToken("t"), hcloud.WithEndpoint(srv.URL), hcloud.WithPollOpts(hcloud.PollOpts{}))
	ctx := context.Background()

	if err := h.EnsureFirewall(ctx); err == nil || rules.Rules != nil {
		t.Fatal("EnsureFirewall must refuse another installation's firewall and write nothing")
	}
	fwOwner = "kubelab-test"
	if err := h.EnsureFirewall(ctx); err != nil {
		t.Fatalf("EnsureFirewall: %v", err)
	}
	var got []string
	for _, r := range rules.Rules {
		if r.Direction != "out" || len(r.SourceIPs) != 0 {
			t.Errorf("rule %+v: only outbound rules, nothing inbound", r)
		}
		got = append(got, r.Protocol+"/"+r.Port+"->"+strings.Join(r.DestinationIPs, ","))
	}
	if want := "tcp/443->2001:db8:aa::1/128 udp/53->2001:db8:aa::2/128 tcp/53->2001:db8:aa::2/128 tcp/80->2001:db8:aa::2/128 tcp/443->2001:db8:aa::2/128"; strings.Join(got, " ") != want {
		t.Errorf("firewall rules\n got %s\nwant %s", strings.Join(got, " "), want)
	}
	if err := h.EnsureFirewall(ctx); err != nil || setRules != 1 {
		t.Errorf("EnsureFirewall on unchanged rules: err %v, %d writes, want 1", err, setRules)
	}

	id, ip, err := h.Create(ctx, "small", Boot{VMID: "vm1", GatewayURL: "https://gw.example", BootKey: "boot-key"})
	if err != nil || id != "42" || ip != "2001:db8:1:2::/64" {
		t.Fatalf("Create = %q, %q, %v", id, ip, err)
	}
	if created["server_type"] != "cpx12" || fmt.Sprint(created["image"]) != "100" || created["location"] != "fsn1" {
		t.Errorf("create body: type %v, image %v, location %v", created["server_type"], created["image"], created["location"])
	}
	if fw, _ := json.Marshal(created["firewalls"]); string(fw) != `[{"firewall":200}]` {
		t.Errorf("firewalls = %s", fw)
	}
	if pn, _ := json.Marshal(created["public_net"]); !strings.Contains(string(pn), `"enable_ipv4":false`) || !strings.Contains(string(pn), `"enable_ipv6":true`) {
		t.Errorf("public_net = %s", pn)
	}
	if _, ok := created["networks"]; ok {
		t.Error("learner VMs must not join a private network")
	}
	labels, _ := created["labels"].(map[string]any)
	if labels[ManagedBy] != "kubelab-test" || labels["kubelab/vm"] != "vm1" {
		t.Errorf("labels = %v", labels)
	}
	ud, _ := created["user_data"].(string)
	for _, want := range []string{"KUBELAB_BOOT_KEY=boot-key", "nameserver 2001:db8:aa::2", `endpoint: ["https://mirror.kubelab.test"]`, `rewrite: {"^(.*)$": "docker.io/$1"}`, `location = "mirror.kubelab.test/ghcr.io"`} {
		if !strings.Contains(ud, want) {
			t.Errorf("user_data lacks %q:\n%s", want, ud)
		}
	}
	if strings.Contains(ud, "token") {
		t.Errorf("user_data = %q", ud)
	}

	if _, err := h.Rebuild(ctx, "42", Boot{VMID: "vm1", GatewayURL: "https://gw.example", BootKey: "fresh-key"}); err != nil {
		t.Fatalf("Rebuild: %v", err)
	}
	if ud, _ := rebuilt["user_data"].(string); !strings.Contains(ud, "KUBELAB_BOOT_KEY=fresh-key") || fmt.Sprint(rebuilt["image"]) != "100" {
		t.Errorf("rebuild body = %v", rebuilt)
	}
	if fmt.Sprint(waited) != "[5 3]" {
		t.Errorf("Rebuild must wait for the rebuild action, polled %v", waited)
	}

	if _, _, err := h.Create(ctx, "huge", Boot{}); err == nil {
		t.Error("unknown size must fail")
	}
	if err := h.Delete(ctx, "42"); err != nil {
		t.Errorf("Delete: %v", err)
	}
	if err := h.Delete(ctx, "43"); err != nil {
		t.Errorf("Delete of a gone server must succeed: %v", err)
	}

	list, err := h.List(ctx)
	if err != nil || len(list) != 1 || list[0].ID != "42" || list[0].VMID != "vm1" {
		t.Fatalf("List = %+v, %v", list, err)
	}
	if selector != "kubelab/managed-by=kubelab-test" {
		t.Errorf("label_selector = %q", selector)
	}
}
