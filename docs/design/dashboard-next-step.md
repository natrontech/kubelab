# Dashboard: the next step

Proposal, 2026-12-08. Nothing is built yet. The owner picks a direction first.

Learners open `/app` and do not know what to do next. The Continue card does not say what it continues or why. The course cards do not say which exercise comes next or where work is missing. Nothing suggests a path. This doc finds the causes in the code, shows three directions with mockups and recommends one.

Mockups: `dashboard-next-step/*.html`, screenshots in `dashboard-next-step/shots/`. The 1440 px shots show a returning learner on Pro: Linux basics and Containers done, 20 of 64 in Kubernetes basics, and one Cluster administration exercise opened yesterday. The 375 px shots show a Pro learner with nothing solved who opened that same exercise once.

## What goes wrong today

**The Continue card picks the last exercise you started, wherever it is.** `apps/web/src/routes/app/+page.server.ts:31` takes the most recent started, unsolved exercise in any course the plan opens. An exercise counts as started once its lab is ready: `startExercise` creates its progress row. Only when nothing is open does it fall back: first to the next exercise of the course touched last (line 37), then to the path, then to the first CKAD-track course (line 39). A Pro learner with 0 solved who started "Back up and restore etcd" once, to look at a Pro course, gets that exercise as "Continue" from then on. It is exercise 2 of 2 in the last module of Cluster administration, an advanced course that comes after Kubernetes advanced. The same happens to a learner halfway through Kubernetes basics who peeked at it yesterday. On Free the locked filter prevents it, because that course is closed.

**The running lab can point somewhere else.** While a lab runs, the "Your lab is running" card opens `recent[0]`, the last exercise opened. That is the same etcd peek, even when Continue would say something else.

**The card says too little.** It names the exercise, the course and the minutes. It does not name the module, the position, the reason, or what comes after. The bar reads "0/8 solved" with no label, so it is unclear whose 8.

**Course cards hide the next step.** `apps/web/src/lib/components/CourseCard.svelte:57` shows "Next:" only when a course is partly solved. A course you opened but did not solve looks the same as one you never touched. There is no per-module progress, so a card cannot show where work is missing.

**No course is ever recommended to a new learner.** `nextCourse()` in `apps/web/src/lib/path.ts:17` needs a course whose `after` courses are all finished. Linux basics has no `after`, so the "Next in your path" badge appears only after a learner finishes a course. A new learner's card falls back to Kubernetes basics without saying why.

**The right column is four counters of one thing.** Level, XP, Solved and Badges all count solved exercises. Streak counts days. For a new learner they read 0, 0, 0 and 0 with three dashed coins.

**Goals exist in the content but not in the app.** Courses carry a `track` (CKAD, CKA, CKS). `content/curriculum/*.yaml` maps exam domains and weights to concepts. Every exercise lists its concepts. There is a practice exam per track (`apps/web/src/lib/exams.ts`). A learner cannot say "I want the CKA", and the dashboard cannot plan for it.

## Goal and measure

A learner who opens `/app` sees in one glance what to do next, in which course and why.

Measure with the events table (`track()` in `apps/web/src/lib/server/events.ts`): the share of dashboard visits followed by a lab start in the same session, and the share of new accounts with a solved exercise on day one. Add a `next_click` event with the reason the card showed, so we learn which reasons people follow.

## References

Mobbin collection "KubeLab dashboard next step" (private to the Natron Mobbin team), 14 references. Duolingo, Coursera, Codecademy and Brilliant are on Mobbin. DataCamp, Khan Academy, Udemy, Pluralsight and KodeKloud are not, so Uxcel, Unity Learn, Babbel and others stand in.

| Product | What it shows | Used in |
| --- | --- | --- |
| [Coursera home](https://mobbin.com/screens/18683325-d982-4756-b06e-4ed52c933b06) | Resume card: program, "Course 1 of 7", the next item, and the career goal with "Edit goal" right below | A, C |
| [Coursera My Learning](https://mobbin.com/screens/ff884482-7343-4d72-b38d-74436b6dc450) | Every course with "Course N of 7" and "Not started"; the next item only on the active course | A, C |
| [Uxcel continue](https://mobbin.com/screens/1cc395af-aa0b-4148-89b9-7872d82a88a9) | Course, current lesson, time left, one Resume button | A |
| [Codecademy path](https://mobbin.com/screens/63e05256-8dd3-4758-9abd-bc84176be27d) | Path sections with progress rings, the certification exam at the end | B, C |
| [Unity Learn pathway](https://mobbin.com/screens/d8b28d0e-d326-49fc-905e-1b817eb0031e) | "Continue pathway", last visited, done missions with dates, the open one expanded | B |
| [Brilliant path choice](https://mobbin.com/flows/b91a9597-2605-40cc-8f11-9f00ad6e75a9) | "Your learning path" with level 1 marked "Recommended", later levels dimmed | B |
| [Codecademy onboarding](https://mobbin.com/flows/9e0051c2-a775-4a37-adcd-a9649df80a60) | "What do you want to achieve?", then a home screen built from the answer | C |
| [Front Academy](https://mobbin.com/flows/c6636474-58e8-42c5-83b3-83c721c9248b) | Role-based path cards, then the path page with module states | C |
| [Duolingo path](https://mobbin.com/screens/a13f2a69-17ab-48d1-b6bd-9b64b5cd426e) | Vertical path, sticky unit header, done, current and locked nodes, "Jump here?" | B |
| [Copilot checklist](https://mobbin.com/screens/297c2971-e2d8-412d-8095-3885d993d668) | Home checklist with a percentage, one open step with its action | C |

Patterns we take:

- The resume card names its position: program, course, next item and "N of M".
- The goal stays on the home screen with a way to change it. It explains the pick.
- Every course row has a state: done with a date, in progress with the next item, or not started.
- One course is marked as the place to start. Later steps say what comes first.

Anti-patterns we avoid:

- A wall of zero counters for a new learner ([Unity Learn](https://mobbin.com/screens/90e21642-8418-4035-a9d7-336a1fff4eb3)). Our right column does this today.
- A resume card without a position ([Codecademy "Keep learning"](https://mobbin.com/screens/6b452ce5-0b98-42e6-84df-7a5f45b42beb)). Our card does this today.
- Promotions above the resume card. The What's new card stays small for this reason.

## Fixes every direction needs

1. **A new pick rule.** In this order:
   1. While a lab runs: its exercise. The running-lab card names it.
   2. The course with the most recent solve (`completedAt` in the learner's progress), if it is unfinished: its started exercise, else its first unsolved one.
   3. Else the start course, if it is unfinished: Kubernetes basics today (open question 2), or the goal's first unfinished course in C.
   4. Else the first unfinished course whose `after` courses are all finished, in catalog order.

   The plan must open the course, as today. An exercise opened in another course never takes the card. The newest such exercise shows as "Also open" with its course and "Comes after Kubernetes advanced". It hides after 14 days and has a dismiss. The account from the owner's screenshot gets the first Kubernetes basics exercise under this rule. Its etcd exercise moves to "Also open".
2. **A card that says where and why.** Course, module with its number, the exercise's position in its module ("Exercise 3 of 5"), minutes, one reason sentence and the next exercise. Reasons come from a fixed set, so they stay true and testable:
   - "You started it on 6 Dec."
   - "Next in Kubernetes basics, the course you are working in."
   - "Kubernetes advanced is next on your path. You finished Kubernetes basics."
   - "It is the first Kubernetes exercise." (nothing solved yet)
   - In C, a second sentence: "Ingress is part of Services and networking, 20% of the CKA."
3. **Course states.** Done (with the date), In progress (with the next exercise and its module), Opened, 0 solved, Not started (with the first exercise or "After X"), and Pro for a locked course. `summarize()` in `catalog.ts` returns the next exercise already. It also needs solved and total per module.
4. **A path start.** `nextCourse()` returns the start course when nothing is finished, so a new learner sees "Start here".

States. The "All done" card stays. On Free, locked courses keep the Pro mark, the Continue card never points at them, and "Also open" never shows a locked exercise. The page is server-rendered, so there is no loading state. The passkey and What's new cards stay above the hero, unchanged.

Accessibility. Each module bar gets a text alternative ("Modules: 3 done, Networking 2 of 5, 10 not started"). Empty segments get a 3:1 outline instead of a faint fill, so the bar does not rely on color alone. States are words on the cards ("In progress", "Opened, 0 solved"), never only a color or an icon. The reason is visible text, not a tooltip.

## Direction A: explain the next step

![Direction A, returning learner, 1440 px](dashboard-next-step/shots/a-explain-desktop.png)

<img src="dashboard-next-step/shots/a-explain-phone.png" alt="Direction A, nothing solved, 375 px" width="300" />

The layout stays. Every piece says more.

- **Continue card.** Eyebrow "Continue · Kubernetes basics". Title "Expose a Pod through an Ingress". Meta "Module 4 of 14, Networking · Exercise 3 of 5 · 10 min". Reason: "You started it on 6 Dec." Next to the button: "Then: Fix an Ingress". The bar at the foot has one segment per module, with "3 of 14 modules done" and "20 of 64 solved".
- **Also open.** A slim row under the card: "Back up and restore etcd · Cluster administration · opened 7 Dec. Comes after Kubernetes advanced." One Open button.
- **Course cards.** Numbered as path steps ("3 · Kubernetes basics"). Cluster administration and Kubernetes security are both step 5, because both follow Kubernetes advanced. Each card has a state chip, a "Next:" or "Starts with:" line, a module bar and the count. The current course has a blue outline.
- **New learner.** "Start here · Kubernetes basics", the first exercise ("Exercise 1 of 6"), and "New to the shell? Start with Linux basics" on the card.
- **Right column.** Solved becomes the headline ("39 of 133 exercises solved") with level and XP in one line under it. Streak shows from day 1. Badges show the earned ones and the next one. Lab time moves into the column. Cut: the separate Solved row, unearned coins, the streak text at 0. A new learner sees one line: "Your first solve earns XP and the First steps badge."

Effort: small. Server changes in `+page.server.ts`, `catalog.ts` and `path.ts`, then `+page.svelte` and `CourseCard.svelte`. No schema change.

Limit: it explains the order but does not ask what the learner wants. A learner who came for the CKS still walks the path in catalog order.

## Direction B: the path is the home

![Direction B, returning learner, 1440 px](dashboard-next-step/shots/b-path-desktop.png)

<img src="dashboard-next-step/shots/b-path-phone.png" alt="Direction B, nothing solved, 375 px" width="300" />

The course grid becomes a map of the path, and the current course opens under it.

- **Continue card.** A slim blue bar with a breadcrumb: "Continue · Kubernetes basics › Networking · exercise 3 of 5 · started 6 Dec", the exercise title, minutes and the button. The map below gives the context, so the card can be short.
- **Path map.** Six course nodes and three practice exams. Steps 1 to 4 run in a line, then the path forks into Cluster administration (CKA) and Kubernetes security (CKS). Each node shows its step, state and count. "You are here" marks the current course. On a phone the map becomes a vertical rail.
- **Current course.** Under the map, its modules as rows of dots (solved, started, up next, not started). The row with the next exercise is highlighted and says "Up next: Expose a Pod through an Ingress". Six modules show, the rest fold behind "8 more modules, 38 exercises". The side card says what comes after: the practice exam, then step 4.
- **New learner.** The hero asks "Where do you start?" with three answers: new to Linux (Linux basics), know the shell (Containers), know containers (Kubernetes basics). "Skipped courses stay open."
- **Right column.** Gone. Level, streak, badges and lab time become four chips next to the greeting, linked to a progress page.

Effort: large. A new map component (desktop SVG, phone rail), the start answer stored per user, a progress page for the removed stats. The current-course panel repeats much of `/app/courses/[id]`.

Limit: the map shows where you are but not why a course matters for your goal. It needs careful work to read well at 375 px.

## Direction C: plan for a goal

As built: [the CKA plan at 1440 px](dashboard-next-step/shots/c-built-plan-desktop.png), [the goal question at 375 px](dashboard-next-step/shots/c-built-question-phone.png) and [the CKA topics](dashboard-next-step/shots/c-built-topics-desktop.png). The mockups below came first.

![Direction C, returning learner with the CKA goal, 1440 px](dashboard-next-step/shots/c-goal-desktop.png)

<img src="dashboard-next-step/shots/c-goal-phone.png" alt="Direction C, nothing solved and no goal, 375 px" width="300" />

Direction A plus a goal. The learner picks a goal once, and the dashboard orders A's pieces for it.

- **Continue card.** Eyebrow "Next for your CKA goal · Kubernetes basics". Same title, module and position as in A. Reason: "You started it on 6 Dec. Ingress is part of Services and networking, 20% of the CKA." The foot shows the plan: "CKA plan · step 1 of 4 · 20 of 88 solved", one segment per course.
- **Plan.** "Your CKA plan" groups A's course cards in plan order: Kubernetes basics, Kubernetes advanced, Cluster administration ("Opened: Back up and restore etcd"), then the practice exam. One line above says "Linux basics and Containers: done, optional for the CKA". Each course appears once.
- **Topics by exam domain.** "CKA topics you practiced: 4 of 24", one bar per domain, sorted by weight (Troubleshooting 30%, Cluster architecture 25%, and so on). It shows where work is missing in the terms of the exam. A topic counts once one solved exercise covers it, with the prefix match described in `content/curriculum/ckad.yaml`. The 4 of 24 is computed from today's content for the mockup learner's 39 solved exercises.
- **Outside your goal.** The other courses, as A's cards. All courses stay open.
- **New learner.** The hero asks "What are you working toward?": prepare for the CKAD, the CKA or the CKS, or learn Linux and containers first. Each answer says its size ("3 courses, 88 exercises"). On Free it also says how many of those courses need Pro. "Not sure? Start with Kubernetes basics" skips the question. The goal can change any time. If the learner already opened an exercise, the matching goal says so ("Your etcd exercise is part of it").
- **Right column.** A's trimmed column, unchanged.

Effort: medium. A `goal` column on the user (one migration), the goal question on the dashboard and in Settings, a plan built from `track` and `after`, and the topic count from the curriculum files.

Limits and rules:

- Wording says "prepare for" and "topics practiced". It never says "ready" or "pass". Checks can be faked, and certificates say "completed".
- The topic count is only as good as the concept tags. Before it ships, a content pass checks that every exercise in a track tags the concepts its domain needs.
- The question must never block the dashboard. Skipping it gives the default start.

## Comparison

| | A: explain | B: path map | C: goal plan |
| --- | --- | --- | --- |
| Says what continues and why | Yes | Yes, as a breadcrumb | Yes, with the exam reason |
| Shows where work is missing | Module bars on each card | Module dots for the current course | Module bars and exam domains |
| Suggests what makes sense | Path order | Path order and a start question | The learner's own goal |
| New learner | "Start here" and a Linux link | "Where do you start?" | "What are you working toward?" |
| Right column | Trimmed | Removed | Trimmed, as in A |
| Schema change | None | Start course per user | Goal per user |
| Size | 4 PRs | 6 to 7 PRs | 7 PRs, the first 4 are A |

## Recommendation

**C, built on A.** A fixes the complaint about the Continue card within days. C reuses all of A and then answers "what makes sense next" with the learner's own goal. KubeLab already sells exam preparation: the tracks, the curriculum maps, the practice exams and the Exam Pass exist, and the dashboard does not use them yet. B looks good but rebuilds the course overview into a map that repeats the course page, and it still cannot say why a course matters to the learner.

PR plan. Each PR has e2e tests for three accounts (nothing solved, a peek outside the path, mid-course) and screenshots at 375 and 1440 px.

1. `fix(web)`: the new pick rule, the running-lab exercise and the "Also open" row. Server first, one line on the card. Fixes the etcd case.
2. `feat(web)`: the Continue card says module, position, reason and the next exercise.
3. `feat(web)`: course card states, module bars, path step numbers, and a path start in `nextCourse()`.
4. `feat(web)`: the trimmed right column.

After PR 4 the dashboard is direction A. Stop here if goals are not wanted.

5. `feat(web)`: `goal` on the user (migration), the goal question on the dashboard for learners without one, and the setting.
6. `feat(web)`: the plan grouping, the goal reason on the Continue card, "Outside your goal".
7. `content` and `feat(web)`: check concept tags per track, then the topics-by-domain card.

## Open questions

1. Which direction: A, B or C? The pick here is C, starting with A's four PRs.
2. Where does a learner start who has nothing solved and no goal: Kubernetes basics (today) or Linux basics (path order)? The mockups use Kubernetes basics with a link to Linux basics.
3. May level, XP, streak and badges shrink to one card? They stay on the page but lose their separate rows.
