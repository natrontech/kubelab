package driver

import (
	"context"
	"fmt"
	"maps"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/hetznercloud/hcloud-go/v2/hcloud"
)

// sizeTypes maps lab sizes to Hetzner server types: "small=cpx12,medium=cpx22".
func sizeTypes(s string) map[string]string {
	types := map[string]string{}
	for _, kv := range strings.Split(or(s, "small=cpx12,medium=cpx22,large=cpx32"), ",") {
		if k, v, _ := strings.Cut(strings.TrimSpace(kv), "="); k != "" && v != "" {
			types[k] = v
		}
	}
	return types
}

// CheckHetzner reports what would stop learner VMs from starting, before it
// does: a server type that is gone, unavailable or deprecated in the
// location, or a snapshot that is missing. It also flags a snapshot older
// than 30 days. It only reads, so a read-only
// token is enough. `lab provider-check` runs it in the weekly maintenance
// workflow (ADR 0008). cfg: token, location, types, image (optional).
func CheckHetzner(ctx context.Context, cfg map[string]string) ([]string, error) {
	opts := []hcloud.ClientOption{hcloud.WithToken(cfg["token"]), hcloud.WithApplication("kubelab", "2"),
		hcloud.WithHTTPClient(&http.Client{Timeout: 30 * time.Second})}
	if cfg["endpoint"] != "" { // tests
		opts = append(opts, hcloud.WithEndpoint(cfg["endpoint"]))
	}
	c := hcloud.NewClient(opts...)
	loc := or(cfg["location"], "fsn1")
	var problems []string
	types := sizeTypes(cfg["types"])
	for _, size := range slices.Sorted(maps.Keys(types)) {
		name := types[size]
		st, _, err := c.ServerType.GetByName(ctx, name)
		if err != nil {
			return nil, fmt.Errorf("server type %s: %w", name, err)
		}
		if st == nil {
			problems = append(problems, fmt.Sprintf("size %s: server type %s no longer exists", size, name))
			continue
		}
		i := slices.IndexFunc(st.Locations, func(l hcloud.ServerTypeLocation) bool { return l.Location != nil && l.Location.Name == loc })
		switch {
		case i < 0 || !st.Locations[i].Available:
			problems = append(problems, fmt.Sprintf("size %s: server type %s is not available in %s", size, name, loc))
		case st.Locations[i].IsDeprecated():
			problems = append(problems, fmt.Sprintf("size %s: server type %s is deprecated in %s, unavailable after %s",
				size, name, loc, st.Locations[i].UnavailableAfter().Format(time.DateOnly)))
		}
	}
	if cfg["image"] != "" {
		id, err := strconv.ParseInt(cfg["image"], 10, 64)
		if err != nil {
			return nil, fmt.Errorf("image must be a snapshot id: %w", err)
		}
		img, _, err := c.Image.GetByID(ctx, id)
		switch {
		case err != nil:
			return nil, fmt.Errorf("snapshot %d: %w", id, err)
		case img == nil:
			problems = append(problems, fmt.Sprintf("snapshot %d no longer exists", id))
		case img.Type != hcloud.ImageTypeSnapshot:
			problems = append(problems, fmt.Sprintf("image %d is a %s, not a snapshot", id, img.Type))
		case img.Status != hcloud.ImageStatusAvailable:
			problems = append(problems, fmt.Sprintf("snapshot %d is %s", id, img.Status))
		case time.Since(img.Created) > 30*24*time.Hour:
			// The snapshot's Debian packages are as old as the snapshot: every new learner VM starts unpatched.
			problems = append(problems, fmt.Sprintf("snapshot %d (kubelab/version %s) was built on %s, more than 30 days ago: "+
				"learner VMs miss the Debian fixes since then. The next release rebuilds it.",
				id, img.Labels["kubelab/version"], img.Created.Format(time.DateOnly)))
		}
	}
	return problems, nil
}
