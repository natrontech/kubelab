---
name: customer-workshop
description: "Prepare a tailored Natron workshop on KubeLab for one customer: agenda, exercise selection, custom exercises in the customer's context, trainer notes, warm pool reservation. Use when Natron books a workshop or a customer asks for one."
argument-hint: "[workshop slug, for example acme-gitops-2027-03]"
---
# Customer workshop: $ARGUMENTS

Everything customer-specific stays private. The public repo never gets a customer name, their stack details or their internal examples.

## Where things live
- Brief, agenda, trainer notes, attendee count: `$KUBELAB_OPS_DIR/workshops/$ARGUMENTS/`.
- Custom exercises: a pack in the private content repo (`$KUBELAB_PRIVATE_CONTENT_DIR`, default `~/code/github.com/natrontech/kubelab-content-private`), one directory per customer with `pack.yaml` (`visibility: org:<organization id>`, never the slug), course ids prefixed with the slug. Only members of that organization and learners of a running workshop of the course see them. Test with `CONTENT_PACKS=<pack dir>`. Production does not load packs yet: wiring it is part of the first customer workshop with custom exercises.

## 1. Brief
Fill `brief.md` from what Natron knows. Ask the owner only for what is missing:
- Audience: roles, Kubernetes level, number of people.
- Goal in one sentence: what can they do afterwards that they cannot today?
- Their stack, only where it matters: distribution, GitOps tool, CI, registry, cloud.
- Format: date, duration, on site or remote, language (materials in English or Hochdeutsch with ss).

## 2. Agenda
- Blocks of 45 to 90 minutes: 10 to 15 minutes of talk, the rest hands-on.
- Reuse public exercises first, listed by id.
- Custom exercises only where the customer's context changes the task (their repo layout, policies, failure modes).
- `agenda.md`: times, block goals, exercise ids, environment profile (size, addons).

## 3. Custom exercises
- `course-builder` steps 4 to 6 on the private repo: profile, exercises, content tests, learner agent.
- Realistic but invented data. No real hostnames, IPs, credentials or code.
- If an exercise helps every learner, write a generic version for `content/` in a separate PR. Every workshop grows the public catalog.

## 4. Logistics
- Create the workshop in the admin console: join code, seats, start, end. This reserves a warm pool from 10 minutes before the start.
- Reservation: attendees plus 10 percent, on the profile's size. Note the expected VM hours in `brief.md`.
- Dry run the day before: join with the code, one environment per block, content tests for the selected exercises.

## 5. Trainer pack
`trainer.md` per block: talking points, common mistakes found by the learner agent and content tests, the first hint to give, expected solve time.

## 6. After the workshop
- Export results (completion per exercise, help requests) to `results.md`.
- Exercises with low completion or many help requests get a content issue.
- Draft the follow-up offer (Pro or Team seats) with the owner. Never send it without their yes.
