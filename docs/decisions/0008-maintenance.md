# 0008: Maintenance by an agent

Status: accepted

## Context

KubeLab depends on things that change without asking: npm and Go modules, base images, k3s in learner VMs and on the platform node, Helm charts, Hetzner server types and images, Ubuntu on the node, and the Kubernetes version of the CNCF exams. Before this decision Dependabot covered npm, Go, Dockerfiles and actions. Nothing covered the other pins, nothing scanned for vulnerabilities, and a red run waited until a person looked.

## Decision

Scripts detect, an agent responds, the owner merges.

1. **Detectors** are plain code and cheap to run:
   - Dependabot: npm, Go, Dockerfiles, image tags in `deploy/` manifests and actions, weekly with a 7-day cooldown.
   - `scripts/pins.sh`: the pins Dependabot cannot parse. That is k3s in two places, helm, yq and three Helm charts.
   - `govulncheck` and `pnpm audit --prod` (high and critical), weekly.
   - `lab provider-check`: server types that are gone, unavailable or deprecated in the location, and a missing snapshot. A read-only token is enough.
   - CI itself, with the nightly content run.
2. **The responder** is Claude Code in `.github/workflows/maintenance.yml`. It starts on weekly findings, on failed CI on `v2`, Dependabot branches and its own branches, on failed releases, and on issues a writer opens and labels `agent`. It follows `docs/runbooks/maintenance.md` and ends with a pull request or an issue that says what it needs.
3. **The owner merges** every agent pull request, alone or through an interactive session.
4. **The platform node** installs security patches daily through `unattended-upgrades`. `make platform-upgrade` does packages, k3s and reboots weekly from an interactive session: dev first, production with the owner's OK.

## Guardrails

- Only trusted events start the agent: the schedule, the owner's dispatch, a writer's labeled issue, and CI on `v2`, release tags and bot branches of this repository. No forks, no comment triggers, no `pull_request_target`.
- The prompt holds ids and sanitized branch names. Logs, issues and release notes are data. The runbook tells the agent to quote and stop when any of it gives orders.
- The agent has no tool that runs repository code, and the project's hooks and settings are not loaded. Tools with flags that could run code are allowed only as exact commands. CI runs the tests, without secrets.
- The agent's environment still holds the Claude GitHub App token, so a prompt injection that gets past all this could misuse it for up to an hour. The App has no `workflows` permission, and rulesets on `v2`, `main` and `v*` tags stop direct pushes and tag pushes. Claude Code removes the API key from the environment of the agent's commands.
- Loops end: after four red CI runs on a bot branch the workflow hands the pull request to a person, the agent never adds the `agent` label, and labels set by bots start nothing.
- No CI job holds an SSH key, a production token or a Hetzner token that can write.
- Each run is capped at 80 turns and 45 minutes. The API key's workspace has a spend limit.

## Consequences

- The owner sets up rulesets, the Claude GitHub App with `ANTHROPIC_API_KEY`, two labels and then `v2` as default branch, in that order (runbook, "Setup").
- Every agent fix waits for a merge. Auto-merge for low-risk paths can follow once the rulesets exist and lesson Markdown is sanitized before rendering: today a change in `content/` could carry script into the page.
- Not automated yet: the weekly snapshot rebuild with a real-VM canary (needs a Hetzner token that can write in CI; decide after the first dev deploy on Hetzner), CVE scans of the built images, and Hetzner price changes (tracked outside this repository).
- `lab provider-check` compiles the whole `lab` binary with the read-only token in its environment. A compromised dependency could read the lab project's servers and firewalls. In production the same dependency already holds a token that can write, so this adds little.
- A new OS release (Ubuntu on the node, Debian in the snapshot) means a new node or snapshot. The owner plans it.
