---
name: exercise-authoring
description: "Format, rules and validation for KubeLab exercises (content format v2). Use when writing, migrating, reviewing or fixing content in content/."
paths:
  - "content/**"
---
# Exercise authoring (content format v2)

## Layout

```
content/<course>/course.yaml                 # title, summary, level, tags, certificate
content/<course>/<NN-module>/module.yaml     # title, summary
content/<course>/<NN-module>/<NN-exercise>/
  exercise.yaml     # title, summary, topology, difficulty, minutes, xp, tags, legacy_source
  README.md         # the task as the learner sees it
  setup.sh          # optional; idempotent; runs as root before the learner starts
  checks/NN-<id>.sh # one check per file; exit 0 = pass; first "# " comment line = title
  hints.md          # hints separated by lines containing only ---
  solution.sh       # runs in content tests
  solution.md       # why it works; shown after solving or giving up
```

The id of an exercise is its path without number prefixes, for example `kubernetes-basics/first-steps/run-pod`. Order comes from the `NN-` prefixes.

`topology`: `k3s` (default, single node), `k3d` (multi-node, paid sizes), `kind` (kubeadm, paid sizes), `linux` (no cluster).

## Rules

- One skill per exercise. Goal in the first one or two sentences of README.md.
- Checks verify the outcome, never the command. Accept every valid solution.
- Checks run at check time, sent by the platform. They are never stored in the guest. Under 5 s each, deterministic, no sleeps.
- Setup is idempotent and does not leak the solution.
- Hints escalate. Hint 1 never contains the full command.
- Current API versions for the k3s version in `images/env`. Pinned image tags.
- No internet beyond the egress allowlist (`images/env/egress-allowlist.txt`).
- Clear international English, short sentences, second person.
- XP: beginner 10 to 30, intermediate 30 to 60, advanced 60 to 120.

## Done means

`make content-test EX=<path>` is green: setup works, every check fails after setup, solution works, every check passes, setup twice works.
