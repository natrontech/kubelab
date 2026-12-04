---
name: launch-readiness
description: "Launch readiness review checklist for KubeLab (Gate G3 and any major release that opens access to more users, such as a waitlist wave). Use before asking Jan for a launch go."
---
# Launch readiness review

Produce `$KUBELAB_OPS_DIR/status/YYYY-MM-DD-launch-readiness.md` with each item marked pass, fail or n/a, plus evidence. Any fail in Security, Data or Operations blocks the launch.

## Security
- [ ] `security-reviewer` run on the full lab plane, auth and billing surface; no open critical or high findings
- [ ] Tests from inside a learner VM: other learner VMs, control plane, internal services and arbitrary internet hosts unreachable; metadata and user-data contain no secrets; evidence attached
- [ ] Egress default deny verified on every provider; registry cache, package proxy and gateway reachable
- [ ] Orphan sweeper, global and per-provider VM caps, budget alerts and kill switch tested
- [ ] Abuse controls live: bot protection, email verification, disposable email block, rate limits, one free environment, mining and scan detection with auto-kill
- [ ] Secrets scan clean (gitleaks), dependency and image scans clean or accepted with reason
- [ ] Security and privacy sign-off requested from Natron's CISO via Jan

## Data and privacy
- [ ] Postgres PITR configured and a full restore tested within the last 7 days (time to restore recorded)
- [ ] Data inventory and retention rules implemented (environment data deleted on schedule, account deletion works end to end)
- [ ] Privacy policy, terms, acceptable use policy, imprint, subprocessor list published (texts approved by Jan)
- [ ] No third-party tracking cookies; analytics cookie-less

## Operations
- [ ] Dashboards: web, API, orchestrator, hosts, environment starts, check executions, queue depth, error rates
- [ ] Alerts with an owner and an escalation path (who is called for an outage)
- [ ] Runbooks: host down, environment start failures, Stripe webhook backlog, email delivery issues, abuse incident, restore from backup
- [ ] Rollback tested for the web app and the orchestrator
- [ ] Public status page live

## Performance and capacity
- [ ] Load test: 40 simultaneous environment starts meet the SLO; waitlist wave sign-up burst handled
- [ ] Capacity plan: provider quotas granted, fallback provider tested by forcing capacity errors, warm pool sizes, cost per learner-hour per provider

## Product
- [ ] Golden-path e2e tests green on staging
- [ ] All migrated exercises pass content CI
- [ ] Billing: test mode end to end with test clocks (trial, upgrade, renewal, failed payment, cancellation, refund), webhooks idempotent
- [ ] Emails: verification, magic link, welcome sequence, waitlist invite render correctly in major clients; SPF, DKIM, DMARC set
- [ ] Accessibility pass on landing, sign-up, dashboard, course player
- [ ] Analytics events firing for the funnel (visit, sign-up, verify, first environment, first check passed, upgrade)

## Launch plan
- [ ] Waitlist waves defined (size, timing, stop criteria), invitation email approved by Jan
- [ ] Support channel and response expectations defined
