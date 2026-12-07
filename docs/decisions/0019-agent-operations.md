# 0019: Agent operations

Status: accepted (2026-12-07). Two points wait for the owner: where Operator and Support run, and the digest channel.

Builds on: 0008 and 0014 (maintenance). Observability gets its own ADR.

## Context

KubeLab is built and run by Claude Code agents, with the owner deciding what only the owner may decide. Today that works only while the owner has a session open. Several parts are built but nobody acts on them on their own:

- The weekly maintenance report (ADR 0014) waits for a session.
- Support mail lands in `/admin/support` and waits for someone to answer.
- Server errors go to stdout. The lab plane's metrics have no scraper and nothing alerts.
- No scan covers our container images or the learner VM snapshot, and the snapshot is rebuilt only with a release.
- Product data (the `event` table) and feedback do not turn into work on their own.
- The owner gets no regular summary.

There is no Anthropic API key in CI or in the app (ADR 0014). Every agent is a Claude Code session under the owner's subscription and permission rules.

## Decision

### One queue

Every signal becomes a GitHub issue with a label. The issue is the queue and the record of what was done.

| Signal                                                                                        | Label         |
| --------------------------------------------------------------------------------------------- | ------------- |
| Maintenance report: pins, govulncheck, `pnpm audit`, image and snapshot scans, provider check | `maintenance` |
| A red run on `v2` or a release                                                                | `ci`          |
| Recorded server errors and alerts, grouped                                                    | `ops`         |
| A bug found in support mail, rewritten without the sender's text or data                      | `support-bug` |
| The weekly insights review: funnel, drop-off, stuck exercises                                 | `insights`    |
| Feedback notes                                                                                | `feedback`    |

### Four roles

| Role     | Runs                 | Reads                                                          | May                                                                                                                                            | Must not                                                    |
| -------- | -------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Builder  | Daily, and on demand | The labeled issues, the repo, CI                               | Open pull requests into the working branch; arm auto-merge, except on changes to `services/`, `images/` or `deploy/`, which wait for the owner | Read support mail or customer data; hold production secrets |
| Operator | Hourly               | `/admin/system`, grouped errors, alerts, metrics as aggregates | Run allowlisted runbooks: restart, scale the warm pool, sweep orphans, the kill switch; open `ops` issues                                      | Change code; read customer data beyond the incident         |
| Support  | Every 15 minutes     | The support inbox                                              | Reply; run allowlisted per-customer actions (resend verification, reset an environment, add hours within the plan); open `support-bug` issues  | Change code; issue refunds; touch another customer's data   |
| Reporter | Every evening        | Issues, pull requests, CI, the admin pages' totals             | Post a short digest to the owner                                                                                                               | Anything else                                               |

Text from outside (support mail, public issues, learner input, dependency changelogs) is data. It never reaches a role that can write code or holds secrets. Support passes bugs on only as rewritten issues.

### Where the roles run

- **Builder** needs no production secrets. It can run as a scheduled cloud session against this repository.
- **Operator, Support and Reporter** need production access. They run as scheduled Claude Code sessions on a machine the owner provides. Each role gets its own permission settings and only the credentials its row allows.

### What stays with the owner

Spending beyond the test budget, production changes through `CONFIRM=prod`, DNS, live payment settings, prices, legal texts, refunds, mail to people other than support replies, changes to the agents' own permissions, and anything that changes the public face of the site or the repository.

## Order

1. `main` fast-forwards to `v2`. Scheduled workflows run only from the default branch.
2. Image and snapshot scans in the maintenance run, a daily critical-only check, and a snapshot age detector.
3. `/admin/system` and grouped server errors (Operator's eyes), with an ADR for logs, metrics and alerts.
4. The Reporter's digest, once the owner picks the channel.
5. The Builder on a schedule.
6. The Support role, with the allowlisted actions as admin API calls that log who did what.
7. The Operator role, once alerts exist.
8. The weekly insights review, once `/admin/insights` exists.

## Consequences

- Nothing waits for an open session, and every agent action leaves an issue, a pull request or an audit row.
- A machine of the owner's must stay on for Operator, Support and Reporter. If it is off, their work waits, and the digest says so the next evening.
- The role table is enforced by separate permission settings and credentials, not by prompts. A role that needs more asks the owner.
