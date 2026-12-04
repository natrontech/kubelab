# 0001: Lab plane on Hetzner Cloud, one VM per learner

- Status: accepted
- Date: 2026-12-04

## Context

Anyone can sign up and gets root. The legacy system ran privileged vClusters on a shared host, which is unsafe for public sign-up. Environments must start fast, cost little, and keep state for single-node clusters.

## Decision

**Isolation.** Every environment is a dedicated Hetzner Cloud VM. The hypervisor is the tenant boundary. Learners are root inside it.

**Network.**
- Each VM has a public IPv4 (Hetzner needs one for egress without a NAT VM). The Hetzner Firewall denies all inbound traffic.
- Outbound is limited by the firewall to the gateway, the egress proxy, the registry mirror and the DNS resolver, all on Natron-controlled IPs. No direct public DNS, so no DNS tunnelling.
- No private networks: Hetzner Cloud Firewalls do not filter them.
- The agent in the VM dials the gateway over WebSocket. Terminal, checks, file access and previews go through that tunnel.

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

**Cleanup.** Every server carries labels `kubelab/env`, `kubelab/managed-by` and `kubelab/expires`. The sweeper deletes servers without a live record. Global and per-size caps and a kill switch stop runaway cost.

**Drivers.** `hetzner` for production, `docker` for local development, demo and content CI (the environment image runs as a privileged container), `fake` for unit tests and the simulation.

## Consequences

- Checks run as root in the guest and can be faked. Certificates state completion, not verification.
- A public IPv4 per VM costs extra per hour and needs the strict firewall above.
- Rebuild keeps the paid hour. If Hetzner billing treats a rebuild differently, the scheduler falls back to delete and create.
