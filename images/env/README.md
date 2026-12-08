# Learner environment

`install.sh` installs everything a learner gets: Debian, k3s, kubectl, helm, Podman (also as `docker`), jq, yq and the editors. Two builds use it:

- `Dockerfile`: the container image for the docker driver (local dev, the demo, content CI). `make env-image`.
- `env.pkr.hcl`: the Hetzner snapshot for the hetzner driver. `make snapshot VERSION=x` with `HCLOUD_TOKEN` of the kubelab project. It ends with `boot-check.sh`: one server boots from the new snapshot and powers off only if `lab` runs, the agent unit starts and k3s has a Ready node.

Both builds add `kubelab-demo`, the exercise web app from `services/lab/cmd/demo`: exercises build it into images `FROM scratch`, with no registry. The release also publishes it as `ghcr.io/natrontech/kubelab-demo`.

The VM runs `k3s.service` at boot. cloud-init writes `/etc/kubelab/agent.env` (gateway URL, VM id, single-use boot key), the registry mirror for k3s and for Podman, and starts `kubelab-agent.service`. SSH is disabled: the agent dials out, nothing dials in.

## First test on Hetzner

Costs one `cpx12` for a few minutes. Delete everything right after.

1. `make snapshot VERSION=test` and note the snapshot id.
2. `hcloud firewall create --name kubelab-learners-test`. No rules means inbound is denied and outbound allowed, which is enough before the egress host exists.
3. Run the orchestrator with `LAB_DRIVER=hetzner`, `HCLOUD_IMAGE=<snapshot id>`, `HCLOUD_FIREWALL=<firewall id>`, `LAB_MIN_POOL=small=0`, `LAB_MAX_VMS=1`, and a `LAB_GATEWAY_PUBLIC` the VM can reach over the internet (the deployed gateway, not localhost).
4. Start one lab, open the terminal, run `kubectl get nodes`.
5. Stop it. Then `lab sweep`, delete the snapshot and the firewall, and check `hcloud server list` is empty.

## Egress

ADR 0004: the firewall allows only the gateway, the egress resolver, the SNI proxy and the registry mirror. Each VM gets the resolver and the mirror (k3s `registries.yaml`, Podman `registries.conf.d`) in its user-data from the Hetzner driver, so one snapshot works with any platform node. `deploy/egress/allowlist.txt` lists the names the proxy lets through.
