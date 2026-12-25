# 0027: Week Pass and a narrower Free for new accounts

Status: accepted (2026-12-25). Built behind a switch that is off. It goes live when the owner sets a Week Pass price and `FREE_NARROW_FROM` in production.

Builds on: 0012 (exam simulator, the Exam Pass). Changes: what Free opens for accounts created on or after the switch date, and which offer a learner on Free meets first.

## Context

Almost nobody meets an offer. In the 30 days before this decision, few learners reached an exercise that Free does not open, and nobody was active in their second week (week-2 retention 0 in both full cohorts). Today's Free opens every beginner course and the first exercise of every other course. That is several hours of content, more than the 2 free lab hours, so most learners stop before any wall.

The only offers were Pro (a subscription) and the Exam Pass (90 days, paid once). Both ask for more commitment than a learner has in their first week.

## Decision

### Narrower Free for new accounts

- `opens()` in `lib/plans.ts` is the one rule every page asks.
- With the switch on, accounts created on or after `FREE_NARROW_FROM` get the first modules of each course (`free` in `course.yaml`, default 1; Kubernetes basics has 2). Visitors without an account see the same rule.
- Older accounts keep today's Free. The lab hours stay as they are: 2, once per account.

### Week Pass

- Plan `week` in `lib/plans.ts`: 7 days, paid once, no renewal. Every course and certificates, no practice exams. Small VM, 240-minute sessions, 30-minute idle stop.
- Each Week Pass has its own 15 lab hours (`perPass`). They count from the pass start and end with the pass. They are not shared with an earlier pass or with the calendar month, and Free minutes before the purchase do not count. A second Week Pass bought during one queues behind it and brings its own hours.
- It reuses the Exam Pass machinery: a Checkout payment, the row `pass_<session>`, the queue, refunds, disputes and withdrawal. A pass queues only behind a pass of its own kind.
- It is the first purchase from Free. It is not sold while Pro, Team, an Exam Pass, a workshop or staff access applies, and not again after an earlier Week Pass ended by a full refund, withdrawal or dispute. Pro or an Exam Pass bought during a Week Pass starts at once; the review page says the Week Pass days run on under it. A running workshop outranks a Week Pass, so its labs get the workshop's limits and its trainer can stop them.
- While it is for sale, Free cannot buy hour packs. Paid plans, the Week Pass included, keep them.
- Every wall a learner on Free meets offers the Week Pass first and Pro monthly second, with prices from `PRICING`. A wall without a price shows no button. Dismissals live in the user preferences.

## Consequences

- The Week Pass is a small, cheap ticket. One dispute costs more than several passes earn, so refund requests need an answer within the reseller's deadline.
- A narrower Free may cost some word of mouth. New cohorts give a clean before and after, because older accounts keep their Free.
- The 60-day read judges wall views (`paywall_view`), Plausible "Choose plan" clicks by position, checkout opens and purchases together. Purchases alone will be too few to decide on.
- After a Week Pass, Free counts all lab time ever used, the pass included, so Free usually has no hours left. This already holds after Pro and the Exam Pass.
- A full refund or a dispute of a Week Pass ends the account's access to another one. A withdrawal does not: it is the learner's right and refunds only the unused share. The terms say so.

## How to switch it off

The Week Pass shows only while `PRICING` has `week.once`. Narrowed Free needs that and `FREE_NARROW_FROM`.

- Remove `week` from `PRICING`: the Week Pass disappears everywhere, checkout refuses it, Free can buy hour packs again, and every account is back on today's Free.
- Remove only `FREE_NARROW_FROM`: Free is today's rule for everyone, and the Week Pass stays on sale.

Running Week Passes keep running until their end in both cases.
