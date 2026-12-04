---
name: status-report
description: "Write the end-of-session status report for Jan. Use at the end of every work session, after a phase, or before handing off."
---
# Status report

1. Write `$KUBELAB_OPS_DIR/status/YYYY-MM-DD.md` (suffix `-2` for a second report that day): done with evidence (PR links, test output, screenshots), not done, blockers, decisions needed, test spend (Hetzner hours and EUR from `hcloud`), next.
2. Rewrite `$KUBELAB_OPS_DIR/STATUS.md` (under 60 lines): phase, now, next, decisions needed, blocked, spend this month, link to the report.
3. Commit and push kubelab-ops.
4. Ping: `scripts/notify.sh "<three lines: done, next, needs Jan>"`.

Short sentences, no em dashes, numbers over adjectives.
