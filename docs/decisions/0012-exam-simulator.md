# 0012: Exam simulator

- Status: accepted (built in `1f85fc6`, tested in `e2e/exam.e2e.ts` and `e2e/exam-pages.e2e.ts`)
- Date: 2026-12-05
- Builds on: 0005 (exams are sketched there; its task schema is not built yet)

## Context

Exam Pass is sold, but KubeLab has no exam mode. ADR 0005 plans exams on seeded task parameters, which do not exist yet. Today's exercises are shell scripts: a setup, checks and a solution, run as root in the learner's VM.

Most setups reset one namespace of their own. Three exercises in Kubernetes basics do not fit together with the rest:

- `deploy-and-scale/fix-deploy` and `troubleshoot/file-manipulation-init-containers` both use the namespace `winter`, and each setup deletes it.
- `deploy-and-scale/revision-history` and `deploy-and-scale/scaling-updating` both use `summer` in the same way.
- `optional/list-crds` checks the number of CRDs in the whole cluster.

## Decision

### Model: a pool without collisions, free navigation

An exam draws its tasks from a pool where no two exercises touch the same namespace, `~/exercise` file or cluster-wide object. Every task can then be set up at the start, and the learner moves between tasks freely and flags the ones to revisit, as in the CKAD. No setup or check can change another task's state.

`src/lib/exams.test.ts` enforces this. It reads the setup, checks and solution of every pool exercise, collects namespaces, files and cluster-wide kinds, and fails when two exercises share one. The exam definition excluded one exercise of each pair above and `list-crds`, and 55 of 58 exercises remained. Since namespaces became seeded parameters, those pairs no longer collide. The Kubernetes exam now leaves out `list-crds` and six one-command tasks from the introduction and networking modules.

We rejected linear tasks (setup when a task opens, checks when the learner moves on, no way back). That works with any pool but loses flagging, and the pool limit costs only three exercises.

### Definitions in code

`src/lib/exams.ts` holds the definitions: track, task count, minutes, pass mark and exclusions. The first one is the Kubernetes practice exam: 10 tasks from the courses on the `ckad` track (Kubernetes basics), 60 minutes, pass at 66 %. No admin UI.

### Draw

Each attempt gets a random seed. A seeded shuffle (mulberry32, partial Fisher-Yates) over the sorted pool picks the tasks. The seed and the drawn exercise ids are stored, so a content change never alters a running attempt.

### Time

- The server sets `deadline_at` when the attempt starts. The browser countdown only displays it, corrected by the server time at page load.
- The exam page boots the lab before it calls start, so boot time does not count. Start refuses when the running lab session ends before the deadline, or when the month's lab hours are shorter than the exam.
- Every action checks the deadline on the server. Setups and flags stop at the deadline.
- Checks still count for two minutes after it (the grace period). When the time runs out, the browser runs the checks of every task one by one, and that takes up to a minute.
- After the grace period, the next read of the attempt settles it with the results stored so far. No background job is needed.

### Setups and checks

- Each task's setup runs once, in the background, the open task first. The server records it in `prepared_at`.
- Checks run when the learner leaves a task, so work counts even if the final request never arrives. They run again for every task at finish. The learner sees no check result until the exam ends.
- A task the server never set up scores 0. Skipping a setup cannot pass a task.
- The browser runs one lab call at a time, as the player does.

### Score and result

Every task weighs the same. A task scores the share of its checks that pass. The exam score is the mean in percent, rounded down.

Some checks pass before the learner starts, because they prove the learner broke nothing: "the other Deployments still run". A check marks this with `guard: true`. Guards count only once another check of the task passes, so a blank task scores 0. Before guards, a blank security task scored about 21 %, and six solved tasks with four blank ones reached about 68 %, over the pass mark. With guards that attempt scores 60 %. Content tests fail when a check that is no guard passes right after setup. Finished attempts keep the score they got. The result page shows, per task, which checks passed with their output, and links to the exercise for review.

### During an exam

No hints, no solutions, no XP. The exam endpoints never write `exercise_progress` or `xp_event`. While an attempt runs, `/api/exercise/*` refuses and `/app/learn/*` redirects to the exam. A result never issues a certificate, and the page calls finished tasks "completed".

### Entitlement

Plans get an `exams` flag: Pro, Exam Pass and Team. It is read through `planFor`, like `allCourses` and `certificates`. Free and Workshop accounts see the exam page with an upgrade prompt, and start refuses them.

### Data

Two tables. `exam_attempt` holds the seed, state (`active`, `finished`, `expired`), deadline and score, with one active attempt per learner (a partial unique index). `exam_task` holds the position, exercise, flag, `prepared_at` and the last check results.

## Limits

- Checks run as root in the learner's VM and can be faked. The score is for practice.
- The lab plane does not close the terminal at the deadline. The page does. A learner who blocks the page's finish gains at most the grace period.
- Setup time counts against the clock. Most setups take a few seconds and run while the learner reads.
- Setup resets the namespaces of the drawn tasks, including practice work in them.
- If the lab stops (idle timeout, session end, Stop), the clock keeps running. A restarted lab restores the saved state, and setups and checks continue.
- The collision test reads scripts. A script that builds names at run time can hide an overlap, so review new pool exercises with that in mind.
- The `cka` exam has 8 tasks in 100 minutes, because its pool is small. It leaves out the tasks that break the node, CoreDNS or the default StorageClass, since every other task depends on them.
- A learner can still look things up outside KubeLab.

## Not now

Seeded task parameters and weights by domain (ADR 0005), per-task weights, a review step inside the exam, exam emails and an admin view of attempts.
