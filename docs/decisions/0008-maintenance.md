# 0008: Maintenance by an agent

Status: accepted. The responder (point 2) is replaced by ADR 0014: no model runs in CI.

## Context

KubeLab depends on things that change without asking: npm and Go modules, base images, k3s in learner VMs and on the platform node, Helm charts, Hetzner server types and images, Ubuntu on the node, and the Kubernetes version of the CNCF exams. Before this decision Dependabot covered npm, Go, Dockerfiles and actions. Nothing covered the other pins, nothing scanned for vulnerabilities, and a red run waited until a person looked.

## Decision

Scripts detect, an agent responds, the owner merges.

1. **Detectors** are plain code and cheap to run:
   - Dependabot: npm, Go, Dockerfiles, image tags in `deploy/` manifests and actions, weekly with a 7-day cooldown.
   - `scripts/pins.sh`: the pins Dependabot cannot parse. That is k3s in two places, helm, yq and three Helm charts.
   - `govulncheck` and `pnpm audit --prod` (high and critical), weekly.
   - `lab provider-check`: server types that are gone, unavailable or deprecated in the location, and a missing snapshot or one older than 30 days. A read-only token is enough.
   - `scripts/image-scan.sh` (Trivy): the published images of the latest release, HIGH and CRITICAL with a fixed version, weekly. CRITICAL daily, posted only when new. `kubelab-env` stands in for the learner snapshot.
   - CI itself, with the nightly content run.
2. **The responder** is Claude Code in `.github/workflows/maintenance.yml`. It starts on weekly findings, on failed CI on `v2`, Dependabot branches and its own `maintenance/` branches, on failed releases, and on issues a writer opens and labels `agent`. It follows `docs/runbooks/maintenance.md`, edits a checkout and writes what it wants published to `maintenance/out/`. A job without a model turns that into a pull request, an issue or comments.
3. **The owner merges** every agent pull request, alone or through an interactive session. The publish job pushes only `maintenance/` branches, never with force, and turns auto-merge off on their pull requests.
4. **The platform node** installs security patches daily through `unattended-upgrades`. `make platform-upgrade` does packages, k3s and reboots weekly from an interactive session: dev first, production with the owner's OK.

## Guardrails

- Only trusted events start the agent: the schedule, the owner's dispatch, a writer's labeled issue, and CI on `v2`, release tags and bot branches of this repository. No forks, no comment triggers, no `pull_request_target`.
- The prompt holds ids and sanitized branch names. Logs, commits and the issue reach the agent as files, and of an issue's comments only those of writers. All of it is data. The runbook tells the agent to quote and stop when any of it gives orders.
- The agent can neither push nor post, and it has no tool that runs repository code. Its only token is the job's read-only workflow token, which expires with the job. Its file tools and read commands stay inside the checkout, and anything that would ask for permission is denied. The project's hooks and settings are not loaded. pnpm and go take their registry, proxy, toolchain and flags from the job's environment. Claude Code removes the API key from the environment of the agent's commands and runs them in their own PID namespace. The job fails if bubblewrap cannot isolate on the runner; the first run's log shows whether Claude Code uses it.
- The agent's changes are read through a copy of `.git` taken before it ran, and nested repositories are refused, so nothing it writes into a git config runs. The publish job runs no model and no repository code. It refuses changes to `.github/`, `.claude/`, `CLAUDE*.md`, `docs/decisions/`, the runbook and the egress allowlist, files that run on a reviewer's machine, symlinks, submodules, and output that looks like a token. It comments only on `maintenance` and `agent` issues and on `maintenance/` pull requests.
- Loops end: four red CI runs on a bot branch hand the pull request to a person, bot branches wait while `v2` is red, the agent runs at most 12 times a day, and labels set by bots start nothing.
- No CI job holds an SSH key, a production token or a Hetzner token that can write.
- Each run is capped at 80 turns and 45 minutes. The API key's workspace has a spend limit.

## Consequences

- The owner sets up rulesets, lets GitHub Actions create pull requests, adds `ANTHROPIC_API_KEY` and two labels, and then makes `v2` the default branch, in that order (runbook, "Setup"). That setting also lets a workflow token approve pull requests. No ruleset here counts approvals today.
- The owner's review is the last gate. A prompt injection can still put a harmful change into a pull request. It cannot merge it, push anywhere else or post a token.
- Agent pull requests never auto-merge, so every agent fix waits for the owner.
- Not automated yet: the weekly snapshot rebuild with a real-VM canary (needs a Hetzner token that can write in CI; decide after the first dev deploy on Hetzner), and Hetzner price changes (tracked outside this repository).
- `lab provider-check` compiles the whole `lab` binary with the read-only token in its environment. A compromised dependency could read the lab project's servers and firewalls. In production the same dependency already holds a token that can write, so this adds little.
- A new OS release (Ubuntu on the node, Debian in the snapshot) means a new node or snapshot. The owner plans it.
