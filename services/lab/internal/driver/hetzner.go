package driver

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"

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
}

// cfg: token, owner, location, types ("small=cpx12,medium=cpx22"), image (snapshot id), firewall (id).
func newHetzner(cfg map[string]string) (*hetzner, error) {
	if cfg["token"] == "" {
		return nil, errors.New("hetzner: token missing")
	}
	imageID, err := strconv.ParseInt(cfg["image"], 10, 64)
	if err != nil {
		return nil, fmt.Errorf("hetzner: image must be a snapshot id: %w", err)
	}
	fwID, err := strconv.ParseInt(cfg["firewall"], 10, 64)
	if err != nil {
		return nil, fmt.Errorf("hetzner: firewall must be an id: %w", err)
	}
	types := map[string]string{}
	for _, kv := range strings.Split(or(cfg["types"], "small=cpx12,medium=cpx22,large=cpx32"), ",") {
		k, v, _ := strings.Cut(kv, "=")
		types[k] = v
	}
	return &hetzner{
		c:        hcloud.NewClient(hcloud.WithToken(cfg["token"]), hcloud.WithApplication("kubelab", "2")),
		owner:    or(cfg["owner"], "kubelab"),
		location: or(cfg["location"], "fsn1"),
		types:    types,
		image:    &hcloud.Image{ID: imageID},
		firewall: &hcloud.Firewall{ID: fwID},
	}, nil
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
		UserData:         cloudInit(b),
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
	userData := cloudInit(b)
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
		out = append(out, Server{ID: strconv.FormatInt(s.ID, 10), VMID: s.Labels["kubelab/vm"], Created: s.Created})
	}
	return out, nil
}

// cloudInit writes the agent config. The learner can read it: see Boot.
func cloudInit(b Boot) string {
	return fmt.Sprintf(`#cloud-config
write_files:
  - path: /etc/kubelab/agent.env
    permissions: "0600"
    content: |
      KUBELAB_GATEWAY=%s
      KUBELAB_VM=%s
      KUBELAB_BOOT_KEY=%s
runcmd:
  - [systemctl, enable, --now, kubelab-agent.service]
`, b.GatewayURL, b.VMID, b.BootKey)
}
