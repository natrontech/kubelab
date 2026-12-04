package driver

import (
	"context"
	"encoding/json"
	"fmt"
	"os/exec"
	"strings"
	"time"
)

// docker runs the environment image as a privileged container. Local
// development, demo and content CI only: a privileged container is no
// isolation boundary.
type docker struct {
	image, owner string
}

func newDocker(cfg map[string]string) *docker {
	return &docker{image: or(cfg["image"], "kubelab-env:dev"), owner: or(cfg["owner"], "kubelab-local")}
}

func (d *docker) Name() string { return "docker" }

var dockerSizes = map[string][2]string{
	"small":  {"1", "2g"},
	"medium": {"2", "4g"},
	"large":  {"4", "8g"},
}

func (d *docker) Create(ctx context.Context, size string, b Boot) (string, string, error) {
	res, ok := dockerSizes[size]
	if !ok {
		return "", "", fmt.Errorf("unknown size %q", size)
	}
	env := []string{"KUBELAB_GATEWAY=" + b.GatewayURL, "KUBELAB_VM=" + b.VMID, "KUBELAB_BOOT_KEY=" + b.BootKey}
	id, err := d.run(ctx, "kubelab-vm-"+b.VMID, res, env)
	return id, "", err
}

func (d *docker) run(ctx context.Context, name string, res [2]string, env []string) (string, error) {
	args := []string{"run", "-d", "--init", "--privileged", "--name", name, "--hostname", "kubelab",
		"--cpus", res[0], "--memory", res[1],
		"--label", ManagedBy + "=" + d.owner, "--label", "kubelab/vm=" + strings.TrimPrefix(name, "kubelab-vm-"),
		"--label", "kubelab/cpus=" + res[0], "--label", "kubelab/memory=" + res[1],
		"--add-host", "host.docker.internal:host-gateway",
		"--tmpfs", "/run", "--tmpfs", "/var/run",
		"-v", "/var/lib/rancher/k3s"}
	for _, e := range env {
		args = append(args, "-e", e)
	}
	out, err := cmd(ctx, append(args, d.image)...)
	return strings.TrimSpace(out), err
}

func (d *docker) Rebuild(ctx context.Context, id string) (string, error) {
	out, err := cmd(ctx, "inspect", "--format", "{{json .Config.Env}}|{{.Name}}|{{index .Config.Labels \"kubelab/cpus\"}}|{{index .Config.Labels \"kubelab/memory\"}}", id)
	if err != nil {
		return "", err
	}
	f := strings.Split(strings.TrimSpace(out), "|")
	var env []string
	if err := json.Unmarshal([]byte(f[0]), &env); err != nil {
		return "", err
	}
	var keep []string
	for _, e := range env {
		if strings.HasPrefix(e, "KUBELAB_") {
			keep = append(keep, e)
		}
	}
	if err := d.Delete(ctx, id); err != nil {
		return "", err
	}
	return d.run(ctx, strings.TrimPrefix(f[1], "/"), [2]string{f[2], f[3]}, keep)
}

func (d *docker) Delete(ctx context.Context, id string) error {
	out, err := cmd(ctx, "rm", "-f", "-v", id)
	if err != nil && strings.Contains(out, "No such container") {
		return nil
	}
	return err
}

func (d *docker) List(ctx context.Context) ([]Server, error) {
	out, err := cmd(ctx, "ps", "-a", "--no-trunc", "--filter", "label="+ManagedBy+"="+d.owner,
		"--format", `{{.ID}}|{{.Label "kubelab/vm"}}|{{.CreatedAt}}`)
	if err != nil {
		return nil, err
	}
	var s []Server
	for _, l := range strings.Split(strings.TrimSpace(out), "\n") {
		f := strings.SplitN(l, "|", 3)
		if len(f) != 3 {
			continue
		}
		t, _ := time.Parse("2006-01-02 15:04:05 -0700 MST", f[2])
		s = append(s, Server{ID: f[0], VMID: f[1], Created: t})
	}
	return s, nil
}

func cmd(ctx context.Context, args ...string) (string, error) {
	out, err := exec.CommandContext(ctx, "docker", args...).CombinedOutput()
	if err != nil {
		return string(out), fmt.Errorf("docker %s: %w: %s", args[0], err, strings.TrimSpace(string(out)))
	}
	return string(out), nil
}

func or(a, b string) string {
	if a != "" {
		return a
	}
	return b
}
