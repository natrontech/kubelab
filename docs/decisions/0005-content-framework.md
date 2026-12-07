# 0005: Content framework

- Status: accepted and built 2026-12-05
- Date: 2026-12-04

## Problem

The legacy format, and the v2 format that copied it, is a folder of shell scripts:

- **Not deterministic.** Setup runs `kubectl delete ns; kubectl create ns` without waiting. Checks parse command output and race against pods starting. 53 image references have no tag, and images come from the internet at run time. With persistence, a task starts on whatever the learner left behind.
- **Not flexible.** Every learner gets the same names and values, so solutions are copy-paste and exam mode is impossible. Nothing is reusable: no shared fixtures, no check library, no environment profiles. One check blob per exercise means no partial progress.
- **Not AI-native.** An AI can write bash, but nothing proves the result. Checks return exit codes, so a tutor cannot tell the learner *why* a check fails. There is no machine-readable objective or concept, so nobody can ask "which CKAD topics have no exercise?"

## Idea

**A task is a verifiable program with a text layer on top.**

- The **core** is the starting state (setup), the goal (checks) and a proof (solution). The harness verifies it mechanically.
- The **text** (README, hints, explanation) sits on top. An AI can rewrite, translate or level it freely, because it never changes the core.

The harness is the oracle. AI generates content, and nothing merges unless the harness proved it.

## Units

| Unit | What it is |
|---|---|
| Pack | A content source with `pack.yaml`: id, visibility (`public`, `org:<id>`, `workshop:<id>`), license. This repo is the public pack. Customer content lives in private packs. |
| Profile | An environment: base image, size, topology (k3s, k3d with N nodes, kind), addons with pinned versions. `profiles/k3s-small.yaml`, `profiles/argocd-medium.yaml`. |
| Fixture | Reusable starting state with parameters: a demo app, a broken Deployment, a Git server. `fixtures/<name>/`. |
| Task | One skill, hands-on. `task.yaml` plus `README.md`, optional `explanation.md` and manifest files. |
| Lesson | Text only. `lesson.md`. |
| Course | Ordered modules of tasks and lessons, with a profile. `course.yaml`. |
| Track | Ordered courses with a certificate rule and an optional exam pool. `track.yaml`. |

## The task file

```yaml
id: deployments/scale-out          # stable; progress is keyed by it
version: 2                         # bump when the core changes
title: Scale a Deployment
profile: k3s-small
difficulty: beginner
minutes: 5
xp: 20
objectives: [Scale a Deployment to a given number of replicas]
concepts: [k8s.deployment, kubectl.scale]

params:                            # rendered per attempt from a seed
  app: { pick: [shop, blog, api] }
  replicas: { int: [3, 5] }

setup:
  fixtures:
    - web-app: { name: "{{app}}", replicas: 1 }

checks:
  - id: replicas
    title: "{{app}} runs {{replicas}} ready replicas"
    k8s: { kind: Deployment, name: "{{app}}" }
    expect: object.status.readyReplicas == params.replicas     # CEL
    fail: "{{app}} has {{object.status.readyReplicas}} ready replicas"
    within: 60s

hints:
  - A Deployment has a field for how many Pods should run.
  - kubectl has a subcommand for exactly this. Try `kubectl scale --help`.

solution:
  run: kubectl -n {{ns}} scale deployment {{app}} --replicas {{replicas}}
```

Text uses `{{param}}` templates without logic. Checks get parameters as CEL variables, never by string substitution.

## Determinism rules

1. **Owned state.** Each task works in namespaces the platform creates and labels `kubelab.ch/task=<id>`. Setup always resets them first, so leftovers never matter.
   - Cluster-scoped changes are declared (`scope: cluster`) and cleaned up.
   - Tasks that touch nodes, the kubelet or etcd set `reset: vm` and get a fresh environment.
2. **Eventual checks.** Every check polls until true or until `within` runs out. No sleeps, no races.
3. **Hermetic.** `content.lock` pins k3s, every addon chart and every image by digest. The harness collects the list from real runs. The registry mirror is generated from the lock, so egress stays closed and an upstream deletion cannot break a lab. Renovate updates the lock, and CI reruns every affected task.
4. **Seeded.** Seed plus task version gives the same rendered task, every time.

## Checks

The guest already runs the `lab` binary. A new `lab check` reads a check spec as JSON and evaluates it. Specs arrive at check time and are never stored in the guest.

| Kind | Evaluates |
|---|---|
| `k8s` | Objects by kind, name or label selector. CEL over `object` or `objects`. |
| `file` | Path exists, mode, content (CEL over `content`). |
| `http` | A request from inside the cluster. CEL over `status` and `body`. |
| `command` | Exit code and output of a command. |
| `script` | Escape hatch: a shell script, exit 0 passes. |

**Why CEL:** Kubernetes already uses it in ValidatingAdmissionPolicy and CRD validation. It is sandboxed, typed and terminates. It is also easy to generate and review. Every result carries the evaluated values, so the tutor and the learner see *why* a check failed.

## Verify ladder

`lab content verify <path>` runs every step for each task. All steps run in CI. Steps 3 and 4 also run nightly.

1. **Lint:** schema, ids, concepts known, profile exists, no untagged image.
2. **Render:** three seeds, every template resolves, every parameter fits its rule.
3. **Prove, in a real environment, per seed:**
   - after setup, the checks fail, except guards (`guard: true`), which prove the learner broke nothing;
   - after the solution, the checks pass within their timeouts;
   - after setup again, the checks fail again.
   Nightly runs every task three times. A task that flips gets quarantined: hidden from the catalog and an issue opened.
4. **Clarity:** the `learner` agent solves the task from the README and hints only.
5. **Production:** completion rate, time against `minutes`, hint use, give-up point. The worst tasks get a rewrite issue every week.

## What this enables

- **AI authoring at scale.** The course-builder writes task files. The harness proves them. The learner agent judges clarity. Humans review a diff with evidence attached.
- **AI tutor.** A tutor gets four inputs:
  - the task core;
  - the failing check with its evaluated values;
  - the authored hints;
  - with consent, the recent terminal commands.

  It helps without giving away the solution. Deterministic checks make its diagnosis reliable.
- **Exams.** Seeded parameters plus a pool by concept weights give a fresh, timed exam every attempt.
- **Gap analysis and recommendations.** `concepts` plus a curriculum map (CKAD domains to concepts) shows missing topics and the next best task per learner.
- **Free text rewrites.** Translation, levels, customer-specific framing: the verified core stays the same.
- **Private content** for customer workshops through private packs, without forks.

## Not now

Quizzes, a concept graph UI, an exam generator, German text and a learner-facing MCP server all fit this model. Each waits until it has a user.

## Migration

1. Add the task schema (Zod in `apps/web`, exported as JSON Schema for editors) and `lab check` with CEL (cel-go).
2. Port the content test runner to the verify ladder.
3. Rewrite the catalog in the new format with the course-builder. Use the 66 legacy exercises as input, not as the source. The CKAD, CKA and CKS curriculum maps set the outline.
