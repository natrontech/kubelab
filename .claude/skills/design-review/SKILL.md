---
name: design-review
description: "Research, specify and review UI with real-world references from Mobbin. Use before building a new screen or flow, when choosing a visual direction, and to review implemented UI against its design brief."
argument-hint: "[flow or screen name]"
---
# Design review

Delegate the heavy lifting to the `ux-designer` agent; keep the decisions in the main session.

## A. New flow or screen
1. Define the user goal and the success metric for the flow.
2. Mobbin research (via the `ux-designer` agent): search screens and flows for the pattern, collect 6 to 12 references with product name and Mobbin URL, summarize repeated patterns and anti-patterns.
3. Brief in `docs/design/<flow>.md`: goal, information architecture, layout per breakpoint (mobile, tablet, desktop), states (empty, loading, error, success, locked by plan), keyboard flow, copy, motion, references.
4. Use existing tokens and components from `packages/ui`. Add new components only when a pattern repeats.
5. Use the frontend-design skill if available for typographic and visual quality.

## B. Visual direction (decision D11)
1. Produce 3 distinct directions, each with: mood references from Mobbin, color palette (light and dark, contrast checked), type scale, component samples (button, input, card, terminal frame, badge, progress), one key screen (course player with terminal).
2. Present them to Jan with the `decision-request` skill. Build the system out only after his choice.

## C. Review implemented UI
1. Run the app and take Playwright screenshots at 390, 768 and 1440 px, light and dark, for every state in the brief.
2. Compare against the brief; list concrete deltas (spacing, hierarchy, states missing, copy).
3. Accessibility pass: axe-core or Playwright accessibility checks, keyboard-only walkthrough, focus visibility, contrast, reduced motion, labels.
4. Add or update visual regression snapshots for stable screens.
5. Report with screenshot paths as evidence.
