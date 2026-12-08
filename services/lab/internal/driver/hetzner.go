package driver

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"regexp"
	"slices"
	"strconv"
	"time"

	"github.com/hetznercloud/hcloud-go/v2/hcloud"
)

// hetzner creates one IPv6-only Cloud server per VM from the golden snapshot,
// behind a firewall that denies inbound traffic and limits egress to the
// platform node (ADR 0001, 0004).
type hetzner struct {
	c        *hcloud.Client
	owner    string
	location string
	types    map[string]string
	image    *hcloud.Image
	firewall *hcloud.Firewall
	// The only destinations learner VMs may reach (ADR 0004).
	gateway, egress netip.Addr
	mirror          string // registry mirror name; resolves to egress
}

// LabFirewall marks the learner firewall with its installation's owner:
// two installations sharing one firewall would overwrite each other's rules.
// Not ManagedBy: the firewall has no VM record and outlives every VM.
const LabFirewall = "kubelab/lab-firewall"

var hostname = regexp.MustCompile(`^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$`)

// cfg: token, owner, location, types ("small=cpx12,medium=cpx22"), image (snapshot id), firewall (id),
// gateway_ip and egress_ip (the platform node's IPv6 addresses for the gateway and for resolver, proxy and mirror),
// mirror (the registry mirror's name).
func newHetzner(cfg map[string]string) (*hetzner, error) {
	if cfg["token"] == "" {
		return nil, errors.New("hetzner: token missing")
	}
	gw, err1 := netip.ParseAddr(cfg["gateway_ip"])
	eg, err2 := netip.ParseAddr(cfg["egress_ip"])
	if err1 != nil || err2 != nil || !gw.Is6() || !eg.Is6() || gw.Is4In6() || eg.Is4In6() || gw.Zone() != "" || eg.Zone() != "" {
		// A Hetzner firewall without outbound rules allows all egress.
		return nil, errors.New("hetzner: gateway_ip and egress_ip must be IPv6 addresses; without them learner VMs would have open egress")
	}
	if !hostname.MatchString(cfg["mirror"]) {
		return nil, errors.New("hetzner: mirror must be a host name; learner VMs pull every image through it")
	}
	imageID, err := strconv.ParseInt(cfg["image"], 10, 64)
	if err != nil {
		return nil, fmt.Errorf("hetzner: image must be a snapshot id: %w", err)
	}
	fwID, err := strconv.ParseInt(cfg["firewall"], 10, 64)
	if err != nil {
		return nil, fmt.Errorf("hetzner: firewall must be an id: %w", err)
	}
	types := sizeTypes(cfg["types"])
	return &hetzner{
		c: hcloud.NewClient(hcloud.WithToken(cfg["token"]), hcloud.WithApplication("kubelab", "2"),
			hcloud.WithHTTPClient(&http.Client{Timeout: 30 * time.Second})),
		owner:    or(cfg["owner"], "kubelab"),
		location: or(cfg["location"], "fsn1"),
		types:    types,
		image:    &hcloud.Image{ID: imageID},
		firewall: &hcloud.Firewall{ID: fwID},
		gateway:  gw,
		egress:   eg,
		mirror:   cfg["mirror"],
	}, nil
}

// EnsureFirewall writes the learner firewall's rules: no inbound rule, so
// nothing comes in, and outbound only to the gateway and the egress host.
// Once a Hetzner firewall has an outbound rule, all other egress is dropped.
// The orchestrator runs it at start and on every sweep, so console drift is undone.
func (h *hetzner) EnsureFirewall(ctx context.Context) error {
	fw, _, err := h.c.Firewall.GetByID(ctx, h.firewall.ID)
	if err != nil {
		return fmt.Errorf("hetzner: firewall: %w", err)
	}
	if fw == nil {
		return fmt.Errorf("hetzner: firewall %d not found", h.firewall.ID)
	}
	if o := fw.Labels[LabFirewall]; o != h.owner {
		return fmt.Errorf("hetzner: firewall %d has %s=%q, want %q", h.firewall.ID, LabFirewall, o, h.owner)
	}
	rule := func(proto hcloud.FirewallRuleProtocol, port string, to netip.Addr, what string) hcloud.FirewallRule {
		return hcloud.FirewallRule{
			Direction:      hcloud.FirewallRuleDirectionOut,
			Protocol:       proto,
			Port:           &port,
			DestinationIPs: []net.IPNet{{IP: to.AsSlice(), Mask: net.CIDRMask(128, 128)}},
			Description:    &what,
		}
	}
	tcp, udp := hcloud.FirewallRuleProtocolTCP, hcloud.FirewallRuleProtocolUDP
	want := []hcloud.FirewallRule{
		rule(tcp, "443", h.gateway, "kubelab gateway"),
		rule(udp, "53", h.egress, "kubelab resolver"),
		rule(tcp, "53", h.egress, "kubelab resolver"),
		rule(tcp, "80", h.egress, "kubelab proxy"),
		rule(tcp, "443", h.egress, "kubelab proxy and mirror"),
	}
	if slices.Equal(ruleKeys(fw.Rules), ruleKeys(want)) {
		return nil // a rewrite would re-apply the rules to every VM
	}
	actions, _, err := h.c.Firewall.SetRules(ctx, h.firewall, hcloud.FirewallSetRulesOpts{Rules: want})
	if err != nil {
		return fmt.Errorf("hetzner: firewall rules: %w", err)
	}
	return h.c.Action.WaitFor(ctx, actions...)
}

// ruleKeys makes rules comparable in any order.
func ruleKeys(rs []hcloud.FirewallRule) []string {
	str := func(p *string) string {
		if p == nil {
			return ""
		}
		return *p
	}
	keys := make([]string, 0, len(rs))
	for _, r := range rs {
		k := fmt.Sprint(r.Direction, " ", r.Protocol, " ", str(r.Port), " ", str(r.Description), " from")
		for _, n := range r.SourceIPs {
			k += " " + n.String()
		}
		k += " to"
		for _, n := range r.DestinationIPs {
			k += " " + n.String()
		}
		keys = append(keys, k)
	}
	slices.Sort(keys)
	return keys
}

func (h *hetzner) Name() string { return "hetzner" }

func (h *hetzner) Create(ctx context.Context, size string, b Boot) (string, string, error) {
	t, ok := h.types[size]
	if !ok {
		return "", "", fmt.Errorf("unknown size %q", size)
	}
	start := true
	res, _, err := h.c.Server.Create(ctx, hcloud.ServerCreateOpts{
		Name:             "kl-" + b.VMID,
		ServerType:       &hcloud.ServerType{Name: t},
		Image:            h.image,
		Location:         &hcloud.Location{Name: h.location},
		UserData:         h.cloudInit(b),
		Labels:           map[string]string{ManagedBy: h.owner, "kubelab/vm": b.VMID},
		Firewalls:        []*hcloud.ServerCreateFirewall{{Firewall: *h.firewall}},
		PublicNet:        &hcloud.ServerCreatePublicNet{EnableIPv4: false, EnableIPv6: true},
		StartAfterCreate: &start,
	})
	if err != nil {
		return "", "", err
	}
	// The /64, not one address: the agent's source address inside it may differ.
	network := ""
	if n := res.Server.PublicNet.IPv6.Network; n != nil {
		network = n.String()
	}
	return strconv.FormatInt(res.Server.ID, 10), network, nil
}

// Rebuild keeps the server, its IP and its paid hour. The user-data, and with
// it the boot key, is new. It returns once the old system is gone.
func (h *hetzner) Rebuild(ctx context.Context, id string, b Boot) (string, error) {
	n, err := strconv.ParseInt(id, 10, 64)
	if err != nil {
		return "", err
	}
	userData := h.cloudInit(b)
	res, _, err := h.c.Server.RebuildWithResult(ctx, &hcloud.Server{ID: n}, hcloud.ServerRebuildOpts{Image: h.image, UserData: &userData})
	if err != nil {
		return "", err
	}
	return id, h.c.Action.WaitFor(ctx, res.Action)
}

func (h *hetzner) Delete(ctx context.Context, id string) error {
	n, err := strconv.ParseInt(id, 10, 64)
	if err != nil {
		return err
	}
	_, _, err = h.c.Server.DeleteWithResult(ctx, &hcloud.Server{ID: n})
	if hcloud.IsError(err, hcloud.ErrorCodeNotFound) {
		return nil
	}
	return err
}

func (h *hetzner) List(ctx context.Context) ([]Server, error) {
	all, err := h.c.Server.AllWithOpts(ctx, hcloud.ServerListOpts{
		ListOpts: hcloud.ListOpts{LabelSelector: ManagedBy + "=" + h.owner},
	})
	if err != nil {
		return nil, err
	}
	out := make([]Server, 0, len(all))
	for _, s := range all {
		out = append(out, Server{ID: strconv.FormatInt(s.ID, 10), VMID: s.Labels["kubelab/vm"], Created: s.Created,
			Off: s.Status == hcloud.ServerStatusOff})
	}
	return out, nil
}

// cloudInit writes the agent config, the resolver and the registry mirror.
// The learner can read all of it: see Boot. The snapshot stays free of
// addresses, so one snapshot works with any platform node.
// The resolver is a plain /etc/resolv.conf: with systemd-resolved, Hetzner's
// own resolvers (which its firewall always lets through) answered first and
// the gateway's name had no AAAA record there.
func (h *hetzner) cloudInit(b Boot) string {
	mirrors, podman := "", ""
	for _, r := range []string{"docker.io", "ghcr.io", "quay.io", "registry.k8s.io", "gcr.io"} {
		// zot stores each registry under its name (deploy/egress/render.sh).
		mirrors += fmt.Sprintf(`        %s:
          endpoint: ["https://%s"]
          rewrite: {"^(.*)$": "%s/$1"}
`, r, h.mirror, r)
		// The same mirror for Podman (containers course).
		podman += fmt.Sprintf(`      [[registry]]
      prefix = "%s"
      location = "%s"
      [[registry.mirror]]
      location = "%s/%s"
`, r, r, h.mirror, r)
	}
	return fmt.Sprintf(`#cloud-config
bootcmd:
  - [sh, -c, "systemctl disable --now systemd-resolved 2>/dev/null; rm -f /etc/resolv.conf; printf 'nameserver %s\\n' > /etc/resolv.conf"]
write_files:
  - path: /etc/kubelab/agent.env
    permissions: "0600"
    content: |
      KUBELAB_GATEWAY=%s
      KUBELAB_VM=%s
      KUBELAB_BOOT_KEY=%s
  - path: /etc/rancher/k3s/registries.yaml
    content: |
      mirrors:
%s  - path: /etc/containers/registries.conf.d/50-kubelab-mirror.conf
    content: |
%sruncmd:
  - [systemctl, enable, --now, kubelab-agent.service]
`, h.egress, b.GatewayURL, b.VMID, b.BootKey, mirrors, podman)
}
