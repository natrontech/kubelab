---
name: exercise-authoring
description: "Format, rules and validation for KubeLab exercises (task format v3, ADR 0005). Use when writing, migrating, reviewing or fixing content in content/."
paths:
  - "content/**"
---
# Exercise authoring (task format v3)

ADR 0005 has the reasons. The schema is `apps/web/src/lib/server/task.ts`, the check runner `services/lab/internal/check`. Every exercise has one: an exercise without `task.yaml` fails the lint.

## Layout

```
content/<course>/course.yaml                 # title, summary, level, tags, certificate
content/<course>/<NN-module>/module.yaml     # title, summary
content/<course>/<NN-module>/<NN-exercise>/
  task.yaml         # metadata, params, setup, checks, hints, solution
  README.md         # the task as the learner sees it, with {{params}}
  solution.md       # why it works; shown after solving or giving up
content/fixtures/<name>.yaml                 # shared manifests, used by setup.fixtures
```

The id of an exercise is its path without number prefixes, for example `kubernetes-basics/first-steps/run-pod`. Order comes from the `NN-` prefixes. `content/03-kubernetes-basics/03-deploy-and-scale/02-scale-deploy` is the reference task.

## task.yaml

```yaml
version: 1                  # raise it when params change: learners get new values
title: Scale a deployment
difficulty: beginner        # beginner | intermediate | advanced
minutes: 5
xp: 20
topology: k3s               # k3s | linux
objectives: [Scale a Deployment with kubectl scale]
concepts: [k8s.deployment.scale]   # dotted, lowercase; for progress and exam coverage
params:
  ns: { pick: [castle, fortress, citadel] }   # letters, digits, . _ - only
  replicas: { int: [3, 5] }
namespaces: ['{{ns}}']      # owned: setup deletes and recreates them
setup:
  fixtures: [{ name: web, with: { image: nginx:1.29-alpine } }]
  manifests: |              # applied with kubectl apply
    ...
  script: |                 # bash, runs last, as root
    ...
checks:
  - id: scaled
    title: The Deployment runs {{replicas}} ready replicas
    k8s: { kind: deployment, name: web, namespace: '{{ns}}' }
    expect: object.spec.replicas == params.replicas && object.status.?readyReplicas.orValue(0) == params.replicas
    fail: '{{object.status.readyReplicas}} of {{replicas}} replicas are ready.'
    within: 60s             # how long a waiting check may poll; default 60s
hints: [...]
solution:
  run: kubectl scale deployment web -n {{ns}} --replicas={{replicas}}
```

`{{name}}` fills a param in README.md, solution.md, hints, titles, setup, solution and check fields. The seed is the user id, or the attempt id in exams, so a learner always sees the same values. Use params where a different value per learner makes copying answers harder: names, namespaces, counts, ports.

## Checks

Each check has exactly one source. Its CEL `expect` sees these variables:

| Source | Fields | Variables | Default expect |
|---|---|---|---|
| `k8s` | kind, name, namespace, selector | `exists`, `object`, `objects` | `exists` |
| `file` | path | `exists`, `content`, `mode`, `dir` | `exists` |
| `http` | url, or service + namespace + port + path; `host` sets the Host header (Ingress, Gateway routes); `port` may be a `{{param}}` | `status`, `body`, `json` | `status == 200` |
| `command` | run | `exit`, `stdout`, `stderr` | `exit == 0` |
| `script` | (the bash itself) | `exit`, `stdout`, `stderr` | `exit == 0` |

`params` is there for every check. Without `name`, a `k8s` check lists objects: `objects.exists(p, ...)`, `objects.size() >= 2`. Read a field that may be missing with `object.status.?readyReplicas.orValue(0)`. CEL has `ext.strings`: `stdout.trim()`, `content.contains(...)`.

`fail` is the message on failure. It fills `{{object.spec.replicas}}` or `{{object.spec.containers.0.image}}` from the check's variables, and `none` when a value is missing. Without `fail`, a command or script check shows its output.

Prefer `k8s`, `file` and `http` over `command`. Use `script` only when nothing else can express it.

A check that passes before the learner starts, because it proves they broke nothing ("the other Deployments still run"), gets `guard: true`. Exams count a guard only once another check of the task passes, so a blank task scores 0. Every other check fails right after setup, and a task needs at least one check that is no guard.

## Rules

- One skill per exercise. Goal in the first one or two sentences of README.md.
- Checks verify the outcome, never the command. Accept every valid solution.
- Checks are sent at check time, never stored in the guest. Deterministic, no sleeps: `within` does the waiting.
- Put the task's resources in owned namespaces. A cluster-scoped resource gets a name from a param and is cleaned up in `setup.script`.
- Setup does not leak the solution.
- Hints escalate. Hint 1 never contains the full command.
- Current API versions for the k3s version in `images/env`. Pinned image tags.
- No internet beyond the egress allowlist (`deploy/egress/allowlist.txt`).
- Clear international English, short sentences, second person.
- XP: beginner 10 to 30, intermediate 30 to 60, advanced 60 to 120.

## Done means

1. `make content-lint`: the schema holds, every `{{param}}` resolves for three seeds, check ids are unique, fixtures exist.
2. `make content-test EX=<path>`: for two seeds, setup works, every check but the guards fails after setup, the solution works, every check passes. Setup runs again at the end.

## Private packs

Customer content lives outside this repo, in a pack: a directory with `pack.yaml` (`id`, `visibility: org:<organization id>`) and the same layout as `content/`. `CONTENT_PACKS` lists pack directories, comma-separated. Members of the organization, and learners in a running workshop of that course, may open its courses. Nobody else sees them: not the catalog, the marketing pages, the sitemap or exam pools. A pack without `pack.yaml` is hidden from everyone. `make content-lint` and `make content-test` include `CONTENT_PACKS`.
