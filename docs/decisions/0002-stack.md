# 0002: Stack and deployment

- Status: accepted
- Date: 2026-12-04

## Decision

- **Monorepo** with pnpm workspaces and one Go module.
- **Web:** SvelteKit (Svelte 5, Tailwind 4) in `apps/web` serves marketing pages, the learner app, the instructor console, admin and the HTTP API. Better Auth for accounts (email and password, magic link, GitHub, Google). Drizzle owns the Postgres schema and every migration.
- **Lab plane:** one Go binary `lab` in `services/lab` with subcommands `orchestrator`, `gateway` and `agent`. pgx with plain SQL.
- **Integration:** Postgres is the shared state. The web app writes environment requests; the orchestrator reconciles them. The web app calls the gateway's internal API to run setup and check scripts. Browsers open terminals on the gateway with short-lived HMAC tokens minted by the web app.
- **Email:** SMTP for sending (Mailpit locally, Resend in production). Resend webhooks for inbound support mail.
- **Payments:** Stripe Checkout, Billing and Customer Portal. Local tests against stripe-mock.
- **Bot protection:** ALTCHA proof of work, self-hosted.
- **Analytics:** Plausible on marketing pages. Product events go to Postgres.
- **Deployment:** container images in GHCR. Kustomize base in `deploy/`, tested on kind. Production runs on Natron's shared Kubernetes cluster through Argo CD, with secrets from OpenBao via External Secrets and Postgres via CloudNativePG.

## Why

Two languages on purpose: the web layer gets SvelteKit's full-stack ergonomics and Better Auth; the lab plane gets Go's concurrency and the Hetzner SDK. Postgres as the only integration point avoids an RPC layer.
