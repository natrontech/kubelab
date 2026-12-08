// Package driver creates, rebuilds and deletes learner VMs on a provider.
package driver

import (
	"context"
	"fmt"
	"time"
)

// Boot is everything a fresh VM needs to dial the gateway. All of it is
// readable by the learner (user-data, container env), so it holds no secret
// beyond the boot key, which the gateway binds to the VM (state, and the
// source IP on Hetzner).
type Boot struct {
	VMID       string
	GatewayURL string
	BootKey    string
}

// Server is a provider resource that belongs to KubeLab.
type Server struct {
	ID      string
	VMID    string
	Created time.Time
	// Off: powered off. The learner is root and can shut the VM down.
	Off bool
}

type Driver interface {
	Name() string
	// Create starts a VM and returns its provider id and public IP ("" if none).
	Create(ctx context.Context, size string, b Boot) (id, ip string, err error)
	// Rebuild wipes the VM back to the image and boots it again with a fresh
	// boot key, so a process the last learner left behind cannot claim the
	// rebuilt VM. It keeps the paid hour on Hetzner. Returns the (possibly new)
	// provider id.
	Rebuild(ctx context.Context, id string, b Boot) (string, error)
	Delete(ctx context.Context, id string) error
	// List returns every server this installation manages.
	List(ctx context.Context) ([]Server, error)
}

// ManagedBy labels every resource so the sweeper can find leftovers.
const ManagedBy = "kubelab/managed-by"

// Guard is a driver that owns network rules for learner VMs. Only the
// orchestrator calls it: at start, failing closed, and on every sweep to undo
// drift. `lab sweep` from a laptop with stale settings must not rewrite them.
type Guard interface {
	EnsureFirewall(context.Context) error
}

func New(name string, cfg map[string]string) (Driver, error) {
	switch name {
	case "docker":
		return newDocker(cfg), nil
	case "hetzner":
		return newHetzner(cfg)
	}
	return nil, fmt.Errorf("unknown driver %q", name)
}
