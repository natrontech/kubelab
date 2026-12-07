# 0002: Stack and deployment

- Status: accepted
- Date: 2026-12-04

## Decision

- **Monorepo** with pnpm workspaces and one Go module.
- **Web:** SvelteKit (Svelte 5, Tailwind 4) in `apps/web` serves marketing pages, the learner app, the instructor console, admin and the HTTP API. Better Auth for accounts (email codes and links, passkeys, GitHub, Google; no passwords since ADR 0011). Drizzle owns the Postgres schema and every migration.
- **Lab plane:** one Go binary `lab` in `services/lab` with subcommands `orchestrator`, `gateway` and `agent`. pgx with plain SQL.
- **Integration:** Postgres is the shared state. The web app writes environment requests; the orchestrator reconciles them. The web app calls the gateway's internal API to run setup and check scripts. Browsers open terminals on the gateway with short-lived HMAC tokens minted by the web app.
- **Email:** Resend's HTTPS API in production (owner, 2026-12-05: no SMTP), SMTP to Mailpit locally. Resend webhooks for inbound support mail.
- **Payments:** Stripe Checkout, Billing and Customer Portal. Local tests against stripe-mock.
- **Bot protection:** ALTCHA proof of work, self-hosted.
- **Analytics:** Plausible on marketing pages. Product events go to Postgres.
- **Deployment:** container images in GHCR. Kustomize base in `deploy/`, tested on kind. Production runs on one dual-stack Hetzner VM with single-node k3s, in a Hetzner project of its own and in the learner VMs' location. It runs web, orchestrator, gateway, Postgres (CloudNativePG, barman-cloud backups to Hetzner Object Storage), DNS resolver, SNI proxy and registry mirror. All internal traffic stays on the node. The Hetzner Firewall opens 80 and 443 to the internet, 53 over IPv6 for learner VMs, and SSH (key only). The Kubernetes API is not exposed. Learner VMs reach the node over IPv6. The orchestrator's token belongs to the lab project, so it cannot touch the platform node.
- **Operations** (changed 2026-12-04: no GitOps for now): `deploy/platform.sh` creates the node and deploys over SSH, with make targets `platform-up`, `deploy`, `platform-test`, `platform-down` and `release`. Agents run them end to end; each is idempotent and asks nothing. A dev node runs the same overlay with real learner VMs and is deleted after each session. A release is a tag: CI pushes the images to GHCR, and production deploys a release after the owner's OK. Production Secrets are sops files encrypted with age; dev generates its own on the node. A second node joins only when load requires it, over a private network for control-plane nodes only.

## Why

Two languages on purpose: the web layer gets SvelteKit's full-stack ergonomics and Better Auth; the lab plane gets Go's concurrency and the Hetzner SDK. Postgres as the only integration point avoids an RPC layer.
