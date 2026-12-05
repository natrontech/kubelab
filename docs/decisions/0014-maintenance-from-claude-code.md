# 0014: Maintenance from Claude Code, no model in CI

Status: accepted. Replaces the responder of ADR 0008.

## Context

ADR 0008 ran Claude Code inside GitHub Actions with an Anthropic API key. The owner decided against an API key in CI (2026-12-05): agents run in the owner's Claude Code sessions, under the owner's subscription and permission rules.

## Decision

- The detectors of ADR 0008 stay. `.github/workflows/maintenance.yml` runs them weekly and on dispatch. When they find something, it comments on the open issue "Maintenance report" (label `maintenance`) or opens one.
- No model runs in CI. No workflow holds an Anthropic key.
- A Claude Code session of the owner works through the issue with `docs/runbooks/maintenance.md`: weekly, after a red run, or when the owner asks. It opens pull requests into `v2` like any session. CI and the rulesets gate them.
- Dependabot, the platform window and the upgrade policy stay as in ADR 0008.

## Consequences

- Nothing fixes a red run while the owner is away. The weekly issue makes sure findings wait in one place.
- The guardrails of ADR 0008 for an unattended agent (publish job, sandbox, turn and run caps, path refusals) go away with it. The session's own permission rules and the security-reviewer agent cover the same ground.
- The workflow needs `issues: write` and nothing else. The `agent` label and the Actions setting that lets workflows create pull requests are not needed.
