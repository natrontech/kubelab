---
name: course-builder
description: "Build a new KubeLab course on any Kubernetes ecosystem topic (Argo CD, Cilium, Kyverno, operators, AI on Kubernetes, agents, a new CNCF project) from research to tested exercises and a course page. Use when a topic is requested, trending, asked for by learners or needed for a Natron workshop."
argument-hint: "[topic, for example 'Argo CD' or 'AI agents on Kubernetes']"
---
# Course builder: $ARGUMENTS

A course is done when every exercise passes its content test, the learner agent solved it from the README alone, and the course is registered for nightly runs. One branch and one PR per course.

## 1. Decide if it is worth a course
- Check `content/` and open issues: extend an existing course before starting a new one.
- Demand signals: learner requests, search volume, CNCF maturity (graduated or incubating beats sandbox), workshop requests in `$KUBELAB_OPS_DIR/workshops/`.
- Put the decision and the signals in the PR description.

## 2. Research the current state
- Current stable version, install method, breaking changes in the last two releases. Read the project's docs and release notes, not blog posts.
- If an exam covers the topic (CKA, CKAD, CKS, CGOA, CCA, PCA), use its published curriculum domains as the outline.
- Research note in the PR: version, sources with dates, what changed recently.

## 3. Outline
- 3 to 8 modules, 3 to 7 exercises each. One skill per exercise, goal in two sentences.
- Order: install, core concept, daily use, troubleshooting, production concerns (security, upgrades, observability).
- At least one troubleshooting exercise per module: setup breaks something, the learner finds it.

## 4. Environment profile
Every course declares what it needs in `course.yaml`:

```yaml
environment:
  size: medium          # small (free), medium, large
  topology: k3s         # k3s | k3d | kind | linux
  addons: [argocd]      # images/env/addons/<name>.sh, installed once per environment
```

- An addon script is idempotent, pins chart and image versions, and finishes in under 90 s on the target size. Measure it.
- Every image and chart it pulls goes on `images/env/mirror.txt`, so the registry mirror serves it and egress stays closed.
- Free tier is small (1 vCPU, 2 GB). If the course needs more, the first module still runs on small so free users get a taste.
- AI topics: Hetzner Cloud has no GPUs. Use CPU-sized quantized models (under 1B parameters) on large, or a mock inference server. Exercises that call a hosted LLM go through a Natron LLM proxy with a per-learner token budget. Never hand learners a provider API key.

## 5. Write the exercises
Follow `exercise-authoring`. Use the `content-author` agent, one exercise per task, in parallel across modules. A task.yaml with params, owned namespaces, CEL checks with fail messages, escalating hints, `solution.run`, and `solution.md`.

## 6. Prove it
1. `make content-test EX=<course>` green for every exercise.
2. `learner` agent on every exercise, with only README.md and hints. Unsolved, or solved only with the last hint: rewrite the README or split the step. Record its result per exercise in the PR.
3. The learner agent's median time stays within 1.5 times `minutes`.

## 7. Ship
- Course page copy and SEO description with `growth-marketer` (no claims beyond what the course teaches).
- Changelog entry: "New course: <title>".
- Add the course's chart and image versions to Renovate, so updates open PRs that run its content tests.
- Confirm the nightly content run picked the course up once before closing the PR.
