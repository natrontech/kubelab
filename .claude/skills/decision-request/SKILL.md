---
name: decision-request
description: "Escalate a decision to Jan without blocking. Use when a decision costs money, is irreversible, touches production, DNS, payments, legal texts, prices, public content beyond the repo, user data, security controls or the brief."
argument-hint: "[short decision title]"
---
# Decision request

Goal: Jan decides in under two minutes from his phone, and work never waits.

1. Check `$KUBELAB_OPS_DIR/decisions.md` and the brief first. Do not ask what is already answered.
2. Add the item to `$KUBELAB_OPS_DIR/STATUS.md` under "Decisions needed": context in two lines, 2 to 4 options with consequences, your recommendation, the default and when you take it (reversible only), what is blocked meanwhile.
3. Ping Jan: `scripts/notify.sh "Decision needed: <title>. Recommendation: <option>. Details in kubelab-ops STATUS.md."`
4. Continue. Reversible: take the default after the deadline and record it in `decisions.md` as "Claude's default". Irreversible or costly: never by default, work on something else.
5. When Jan answers: record it in `decisions.md` with the date, remove it from STATUS.md, write a public ADR if the reasoning is technical.
