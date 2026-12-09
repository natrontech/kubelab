---
paths:
  - "services/**"
  - "images/**"
---
Lab plane rules. Design: `docs/decisions/0001-lab-plane.md`.

- Everything from a learner VM is hostile: agent messages, terminal output, check output, archives. Authenticate, validate, bound sizes, time out.
- The learner is root and reads cloud-init user-data. Only a single-use bootstrap token goes there. Identity and assignment arrive over the tunnel at claim time.
- Egress is default deny at the Hetzner Firewall. Allowed: gateway, egress proxy, registry mirror, DNS resolver. A new allowlist entry needs a reason in the PR and a `security-reviewer` run.
- No inbound rules. No private networks. The agent dials out.
- Every provider resource carries labels `kubelab/managed-by` (the installation) and `kubelab/vm` (the VM record). The sweeper deletes anything without a live record. It leaves servers the database never had a record for when there are two or more: that is a wrong or empty database, and those go by hand. No resource without a cleanup path.
- Provider calls are idempotent (labels), retried with backoff and rate-limit aware.
- Plan limits (hours, size, one active environment) are enforced in the control plane, never in the guest.
- Archives: size-limited, scoped per environment owner, restored only into that owner's VM, extracted without following symlinks or absolute paths.
- Changes here need a `security-reviewer` run before merge.
