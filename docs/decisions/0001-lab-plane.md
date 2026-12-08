# 0001: Lab plane on Hetzner Cloud, one VM per learner

- Status: accepted
- Date: 2026-12-04

## Context

Anyone can sign up and gets root. The legacy system ran privileged vClusters on a shared host, which is unsafe for public sign-up. Environments must start fast, cost little, and keep state for single-node clusters.

## Decision

**Isolation.** Every environment is a dedicated Hetzner Cloud VM. The hypervisor is the tenant boundary. Learners are root inside it.

**Network.**
- Learner VMs are IPv6-only. A Primary IPv6 costs nothing, and the account's 100 Primary IPs then cover 100 concurrent VMs instead of 50 (an IPv4 and an IPv6 each count).
- The cluster inside a VM is dual-stack with IPv4 first, like the docker driver, because many images listen on IPv4 only. The node's IPv4 address sits on a host-local dummy interface (`kubelab-k3s net`). Pods reach over IPv4 only what the host reaches: the Hetzner metadata service and DHCP routes, no internet. Pod IPv6 traffic leaves masqueraded to the VM's own /64.
- The Hetzner Firewall denies all inbound traffic. Outbound it allows only the platform node's IPv6: gateway 443, DNS resolver 53, SNI proxy 80 and 443, registry mirror 443 (0004). No direct public DNS, so no DNS tunnelling.
- The platform node is dual-stack. Its proxy reaches IPv4-only destinations for the VM, so the VM never needs an IPv4.
- No private networks: Hetzner Cloud Firewalls do not filter traffic inside them.
- The agent in the VM dials the gateway over WebSocket. Terminal, checks, file access and previews go through that tunnel.
- The gateway binds a boot key to the VM's /64. The agent's source address inside the /64 can differ from the address Hetzner reports.

**Boot and identity.** VMs boot from a golden snapshot (Packer, `images/env`). Cloud-init carries only a single-use bootstrap token and the gateway URL. The learner can read both; the token is worthless after the first connect. The assignment to a learner arrives over the tunnel at claim time.

**Sizes.** Free: CPX12-class VM (1 vCPU, 2 GB), k3s single node. Paid: CPX22 and larger, k3s, k3d (multi-node) or kind (kubeadm).

**Scheduling around the paid hour.** Hetzner bills every started hour while a server exists. The scheduler treats the paid hour as the unit:
- Each VM records `paid_until`.
- A released VM with paid time left is rebuilt from the snapshot and returned to the pool.
- Claims take the pool VM whose paid hour ends soonest.
- A VM is deleted only shortly before `paid_until`, and only if the pool has a surplus.
- The pool target per size follows demand per hour of week. Workshops reserve pools ahead of their start.
- A simulation with the fake driver compares billed hours against a naive create-and-delete scheduler. It runs as a test.

**Persistence.** Only single-node k3s environments keep state. On release the agent streams a tar.zst of the k3s data and the home directory through the tunnel; the gateway writes it to object storage. On the next start it streams back. VMs never hold storage credentials.

**Cleanup.** Every server carries labels `kubelab/managed-by` (the installation) and `kubelab/vm` (the VM record). The sweeper deletes servers without a live record. Two or more servers the database never had a record for stay: that is a wrong or empty database, where every learner VM would go. Global and per-size caps and a kill switch stop runaway cost.

**Image freshness.** Packer rebuilds the snapshot every week. A canary VM boots it, checks boot time, the egress lockdown, archive and restore and a few exercises, then is deleted. That costs about one VM-hour per week.

**Drivers.** `hetzner` for production, `docker` for local development, demo and content CI (the environment image runs as a privileged container), `fake` for unit tests and the simulation.

## Consequences

- Checks run as root in the guest and can be faked. Certificates state completion, not verification.
- IPv6-only VMs depend on the platform node for every outbound connection. If it is down, labs cannot pull images or reach the internet.
- Rebuild keeps the paid hour. If Hetzner billing treats a rebuild differently, the scheduler falls back to delete and create.
