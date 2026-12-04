# KubeLab 2.0

Hands-on Kubernetes and Linux labs in the browser. Every learner gets a disposable VM. Owner: Natron Tech AG. Branch `v2` holds the rewrite; `main` keeps the legacy code until launch.

Intent, scope and what needs the owner: the private brief in `$KUBELAB_OPS_DIR/brief/BRIEF.md` (default `~/code/github.com/natrontech/kubelab-ops`). Decisions: `$KUBELAB_OPS_DIR/decisions.md`. Status: `$KUBELAB_OPS_DIR/STATUS.md`. Public technical decisions: `docs/decisions/`.

# Layout

- `apps/web`: SvelteKit app. Marketing pages, learner app, instructor console, admin, auth (Better Auth), billing (Stripe), email. Drizzle owns the Postgres schema and every migration.
- `services/lab`: one Go binary `lab` with subcommands `orchestrator`, `gateway`, `agent`. Talks to Postgres with pgx and plain SQL.
- `images/env`: the learner environment (Debian, k3s, tools, agent). The same install script builds the local container image and the Hetzner snapshot.
- `content`: courses and exercises (format v2), tested in CI.
- `deploy`: Kustomize base and the kind overlay. The natr-shared-001 overlay lives in applications-natron.

# Commands

- Install: `make install`
- Local stack (Postgres, Mailpit, stripe-mock, MinIO): `make up`, stop with `make down`
- Dev: `make dev` (web on :5173, orchestrator and gateway on the host)
- Fast checks (Stop hook, under 2 min): `make check-fast`
- Full checks: `make check`
- One Go test: `cd services/lab && go test ./internal/sched -run TestName`
- One TS test file: `pnpm --filter web exec vitest run src/lib/x.test.ts`
- E2E: `make e2e`
- Content tests: `make content-test` (one exercise: `make content-test EX=kubernetes-basics/02-first-steps/01-pods`)
- Demo with seed data and the feedback button: `make demo`
- Kind deployment test: `make kind-test`

# Conventions

- Conventional commits. Small PRs into `v2`, auto-merged when CI is green. Every PR states its evidence (test output, screenshot).
- Never edit a committed migration. Generate a new one with `pnpm --filter web db:generate`.
- Nothing internal in this public repo: no prices, budgets, costs, people, internal hostnames, customer data. Those go to kubelab-ops.
- Writing: short sentences, no em dashes, no filler words. Sentence-case headings.

# Gotchas

- Learners are root in their VM and can read cloud-init user-data. No secrets in user-data or images. See `.claude/rules/lab-runtime.md` before touching `services/` or `images/`.
- Hetzner bills per started hour while a server exists, also when stopped. Recycle within the paid hour, delete just before it ends.
- Hetzner Cloud Firewalls do not filter private networks: never put learner VMs on one.
- Checks run as root inside the guest and can be faked. Certificates say "completed", never "verified".
- Previews use a separate domain, never a kubelab.ch subdomain.
- Library versions move fast. Check current docs before adding or upgrading a dependency.
- Run checks through make (`make check-fast`, `make check`). `svelte-kit sync` or vitest outside the make env rewrites the generated env config and the dev server then fails with `env_invalid`.
