# 0018: Learning paths from `after` in course.yaml

Status: accepted (2026-12-05)

Renumbered from 0015 on 2026-12-06: another ADR had the same number.

## Context

A learner who finishes a course gets no hint about what to take next. ADR 0005 planned a `track.yaml` with ordered courses. Four courses do not need a second file.

## Decision

- A course lists the courses it follows: `after: [containers]` in `course.yaml`. Today: Linux basics, Containers, Kubernetes basics, Kubernetes advanced.
- `after` may only name a course listed before it. `make content-lint` rejects anything else, so there are no typos and no cycles.
- The next course is the first unfinished course whose `after` courses are all finished (`src/lib/path.ts`). Rule-based, no AI.
- The app shows it on the dashboard card, on a finished course page and after the last exercise of a course. A finished course page also links the practice exam for its `track`.
- A learner who has not finished a course gets no path suggestion. The dashboard keeps its first-lab start.

## Consequences

- A branch (CKAD or CKA after Kubernetes basics) is two courses with the same `after`.
- A private pack can join a path by naming a public course in `after`, because `CONTENT_DIR` loads before `CONTENT_PACKS`.
