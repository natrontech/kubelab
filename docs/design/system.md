# KubeLab design system

KubeLab looks like a well-kept terminal on good paper: warm graphite neutrals, one blue accent, mono for anything a machine would print. Blue is the brand: links, focus, progress and XP. Green is kept for one thing, a passing check, so that moment stands out.

Tokens live in `apps/web/src/routes/layout.css`. Token names did not change, so every page picks up the new values without edits. The reference screens are the landing hero, the dashboard (`/app`) and the exercise player (`/app/learn/...`).

Screenshots are in `docs/design/shots/` (`before-*.png`, `after-*.png`, 1440 × 900, light).

## What was wrong

Measured on `v2` at `d27c4cc`.

- **Color.** The accent was Tailwind blue (`#2557d6`) on a blue-gray canvas. It read as a default template. Primary buttons, links, XP and the "up next" eyebrow all used the same blue, so nothing stood out.
- **Type.** One family, one weight story. Labels were sentence case at 14 px in some places, uppercase tracked 12 px in others ("UP NEXT"). Counters mixed "5 d", "59.7 h left" and "59 h 43 min left" on screens a click apart.
- **Density.** The dashboard hero card was 235 px tall for one title and one button, with a 160 px faded icon filling the rest. The stats card stacked three equal-weight blocks with no hierarchy.
- **Components.** Pills (`rounded-full`) for streak, level, badges and course tags made every chip look like a status. The disabled Check button was pale blue on white and looked broken. The terminal used a navy that matched nothing else on the page.
- **Spacing.** Section gaps on the landing page jumped between `py-12`, `py-16`, `py-20` and `py-28` without a rule.
- **Copy.** See `docs/design/copy.md`. Headlines restated the product name, button labels drifted ("Open exercise", "Start my first lab", "Up next"), and some lines said the same thing twice.

## References

Mobbin collection "KubeLab design refs" (private to the Natron Mobbin team). What each one taught:

| Screen           | Why it is there                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| Stripe Shell     | Terminal and a structured side panel in one frame with hairline borders. Model for the player. |
| Replit workspace | Narrow task pane, wide code pane, compact top bar. Split ratio reference.                      |
| Devin onboarding | Checklist with a "1 of 6" counter and a thin bar. Same shape as our check list.                |
| fal dashboard    | Small type, labels above values, dense stat tiles. Density target for `/app`.                  |
| Square home      | One dark hero card with a mono label beside light cards. Template for the continue card.       |
| incident.io hero | One warm accent on a neutral canvas is enough to be recognisable. No gradients needed.         |

### Second round: signature elements

The first pass was judged generic. These four sections each have one element that makes the site recognisable. KubeLab takes one idea from each and combines them.

| Section                          | Signature                                                        | What KubeLab took                                                                |
| -------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Shopify Editions, developer hero | Colored glow bleeding out behind the product window              | `glow-accent`: blue light pooled behind the hero terminal and the dashboard card |
| Antimetal hero                   | Fine grain on near-black                                         | `grain`: an SVG noise overlay on dark stages, so they feel printed, not flat     |
| ToDesktop hero                   | Mono chip above the headline, a real terminal as the hero object | The hero terminal plays a real exercise: type, run, checks turn green, +20 XP    |
| Frontify developer hero          | Serif display on a dev page                                      | Tried a serif italic accent (ADR 0006), rejected                                 |

## Tokens

### Color

Light is the default. Dark uses the same names and is applied with `data-theme="dark"` on any element (see the handoff note for why it is not automatic yet).

| Token         | Light     | Dark      | Use                                     |
| ------------- | --------- | --------- | --------------------------------------- |
| `canvas`      | `#f6f6f3` | `#0b0c0b` | Page background                         |
| `surface`     | `#ffffff` | `#131413` | Cards, panels, inputs                   |
| `subtle`      | `#efefea` | `#1c1e1c` | Hover rows, inline code, progress track |
| `line`        | `#e4e3dd` | `#262826` | Borders and dividers                    |
| `line-strong` | `#cdccc4` | `#383b38` | Hover borders                           |
| `control`     | `#8a897f` | `#6c6f69` | Input borders (3:1 non-text)            |
| `fg`          | `#121211` | `#edede8` | Text, primary button                    |
| `fg-2`        | `#3b3b37` | `#c4c5bf` | Body copy                               |
| `muted`       | `#66655e` | `#9a9c95` | Meta text, 5.2:1 on canvas              |
| `faint`       | `#a3a29a` | `#5d605a` | Icons only, never text                  |
| `accent-500`  | `#3b6ff0` | `#5b8cff` | Progress, XP, fills                     |
| `accent-600`  | `#2557d6` | `#7aa2ff` | Links, focus ring, text                 |
| `accent-700`  | `#1d46b0` | `#a3bfff` | Hover, text on `accent-50`              |
| `success-600` | `#16803c` | `#5bd68a` | Passing checks, done states             |
| `warning-500` | `#e08a0b` | same      | Streak flame, icons                     |
| `warning-700` | `#8f4c05` | `#f5b54a` | Warning text                            |
| `danger-600`  | `#c2301f` | `#ff8070` | Errors, failing checks                  |
| `term-bg`     | `#0d0e0d` | same      | Terminal, dark hero cards               |
| `term-accent` | `#7aa2ff` | same      | Prompt, cursor, focus on dark           |

Rules:

- Blue is for links, focus, progress and XP. Never decoration.
- Green is for success only: a passing check, a finished course.
- Primary buttons are ink (`fg`). Blue fills stay on progress, so one blue button does not compete with every bar on the page.
- The accent scale is the v2 blue, unchanged. Only the neutrals around it moved to warm graphite.
- Every text pair meets 4.5:1. Borders that identify a control meet 3:1.

### Type

Inter Variable for UI (features `cv11`, `ss01`, `ss03`). JetBrains Mono Variable for everything a machine prints: commands, counters, XP, timers, eyebrows, badges. Both were already installed.

| Token       | Size / line | Tracking | Use                      |
| ----------- | ----------- | -------- | ------------------------ |
| `text-2xs`  | 11 / 16     | +0.04em  | Mono eyebrows and badges |
| `text-xs`   | 12 / 16     | 0        | Meta, mono counters      |
| `text-sm`   | 14 / 20     | 0        | UI default               |
| `text-base` | 16 / 24     | 0        | Body                     |
| `text-lg`   | 18 / 26     | 0        | Lead paragraphs          |
| `text-xl`   | 20 / 28     | -0.012em | Panel titles             |
| `text-2xl`  | 24 / 30     | -0.018em | Page titles in the app   |
| `text-3xl`  | 32 / 38     | -0.024em | Marketing section titles |
| `text-4xl`  | 44 / 48     | -0.032em | Hero on mobile           |
| `text-6xl`  | 60 / 62     | -0.04em  | Hero on desktop          |

Headings use `text-balance`, lead paragraphs `text-pretty`. Numbers use `tabular-nums`.

### Spacing

Tailwind's 4 px scale. Fixed rhythm:

- Inside a card: `p-5` (20 px). Between stacked rows inside a card: a `border-t` instead of a gap.
- Between cards in a grid: `gap-4`.
- Between page sections in the app: `mt-12`. On marketing pages: `py-24` desktop, `py-16` mobile.
- Page gutter: `px-4` mobile, `px-8` from `md`.

### Radii, borders, shadows

| Token          | Value | Use                           |
| -------------- | ----- | ----------------------------- |
| `rounded-xs`   | 3 px  | kbd, inline code              |
| `rounded-sm`   | 5 px  | Badges                        |
| `rounded-md`   | 7 px  | Buttons, inputs, check rows   |
| `rounded-lg`   | 10 px | Cards, panels                 |
| `rounded-xl`   | 14 px | App window, dialogs           |
| `rounded-full` |       | Status pills and avatars only |

Borders carry structure. Cards have a 1 px `line` border and no shadow. Shadows lift floating things only: `shadow-md` for menus and toasts, `shadow-lg` for dialogs, `shadow-window` for the hero app window. `shadow-glow` marks a focused terminal.

Texture: `grid-dots` draws a 20 px dot grid in `currentColor`. Use it behind the landing hero (masked) and inside dark hero cards. Nowhere else.

### Depth

Light pages stay flat: borders, no shadows. Depth lives on dark stages only.

- **Stage.** A `term-bg` panel with `rounded-2xl`. Layers from back to front: `glow-accent`, `grid-dots` at 40 %, `grain`, then the content.
- **Glow.** `glow-accent` is two blue radial gradients. Place it behind a dark object, never behind text on light.
- **Grain.** `grain` is an inline SVG noise in `overlay` blend at 35 %. Dark stages only.
- **Layered cards.** The dashboard stats card gets `shadow-md` so it sits above the dark continue card.

## Components

All are Tailwind utilities in `layout.css`. Use them before writing a long class list.

**Buttons.** Height 36 px (`btn`), 32 px (`btn-sm`), 44 px (`btn-lg`). Press moves 1 px down.

| Utility         | Look                  | Use                                                                  |
| --------------- | --------------------- | -------------------------------------------------------------------- |
| `btn-primary`   | Ink fill, canvas text | One per view. Check, Start free, Continue.                           |
| `btn-accent`    | Blue fill             | Only for confirming a success, such as "Next exercise" after a pass. |
| `btn-secondary` | Surface, 1 px border  | The second action.                                                   |
| `btn-ghost`     | Text only             | Toolbars, Prev and Next.                                             |

Disabled is 50 % opacity and `cursor-not-allowed`. A button that runs shows a spinner and a verb in progress: "Checking", "Booting".

**Inputs.** `field` is 36 px with a 60 % `control` border that goes solid on hover. Focus: blue border plus a 3 px `accent-100` ring. `label` sits above, always visible. Errors go below the field in `danger-600` with `role="alert"`.

**Controls.** Never use a native `<select>`, `<datalist>` or `<input type="date|time|datetime-local|number|color">`. They look different in every browser and ignore our tokens. Use the components in `src/lib/components/` (ADR 0010), built on bits-ui in the shadcn-svelte style:

| Need                     | Component       | Notes                                                                         |
| ------------------------ | --------------- | ----------------------------------------------------------------------------- |
| Pick one of a short list | `Select`        | Trigger looks like `field`, list in a `rounded-xl` popover with a check.      |
| Pick one of a long list  | `Combobox`      | Type to filter. Time zones use it.                                            |
| Date and time            | `DateTimeField` | Typed segments plus a calendar. Binds `YYYY-MM-DDTHH:mm`, week starts Monday. |
| Whole number             | `field` input   | `inputmode="numeric" pattern="[0-9]*"`, no spinner buttons.                   |

Each one submits through a hidden input with `name`, so form actions need no changes. Mobbin references: Microsoft Copilot settings and Attio for the select list, Gumloop and Klaviyo for the date field with its calendar popover.

**Cards.** `card` is border plus surface, nothing else. Interactive cards change border to `line-strong` on hover. Stack sections inside one card with `border-t` rather than nesting cards.

**Badges.** `badge` is a 20 px mono label with a border. Use it for level, track and earned badges. Do not use pills for these.

**Course look.** Each course has its own icon and hue, set in `course.yaml` with `icon` and `color`. The lists live in `src/lib/course-look.ts`; `make content-lint` rejects anything else, and a course without them gets `layers` on `slate`.

| Course              | Icon        | Color    |
| ------------------- | ----------- | -------- |
| Linux basics        | `terminal`  | `ink`    |
| Containers          | `container` | `teal`   |
| Kubernetes basics   | `helm`      | `indigo` |
| Kubernetes advanced | `cluster`   | `violet` |
| Kubernetes security | `shield`    | `slate`  |

Spare for new courses: `gateway`, `layers` and `plum`. The exam pages give each curriculum domain a hue in list order; the CKS has six domains, so the list has six hues. The icons are drawn for KubeLab on a 24 px grid; the helm has seven spokes as a nod to Kubernetes, not its logo. Do not add third-party logos without checking their trademark rules (CNCF artwork has its own).

The hue appears in these places only. Blue keeps meaning XP and links, green keeps meaning success:

- `CourseMark`: a solid tile with the glyph, 24, 40 or 56 px. Course cards, the course header, the player breadcrumb, the certificate.
- A watermark: the glyph at 7 % opacity, cut off by the card edge. Course cards and the certificate.
- `--hue-soft` as the course header background, and `--hue` as the certificate's top bar.
- `CourseProgress`: a ring around the tile fills in `--hue` with solved out of total exercises. A complete course gets a green check on the ring and a green "Completed" pill. Course cards, the course header, the public course list for signed-in learners. The course page's sidebar bar fills in `--hue` too.

`Certificate` is the one certificate design. `/c/[id]` shows it full size. The course page renders it at 800 px, scales it to the sidebar and stamps "Preview" until the learner has earned it.

Screens: `shots/course-look-*.png`, `shots/course-progress-*.png`.

`hue(color)` in `course-look.ts` sets `--hue`, `--hue-soft` and `--hue-glyph` on an element; children use `bg-(--hue)` and friends. The fill carries its glyph at 3:1 or more. Course text stays in `fg` and `muted`.

**Eyebrow.** `eyebrow` is an 11 px mono uppercase label in `muted`. It labels a section or a stat. It replaces the mix of tracked caps and bold 14 px labels.

**Nav.** Top bar 56 px, surface with a bottom border and backdrop blur. Active item: `subtle` background, `fg` text, `aria-current="page"`. Streak and level sit right, as mono numbers.

**Terminal frame.** `term-bg` with a 40 px `term-chrome` bar. The tab reads `~ bash` in mono, with the tilde in `term-accent`. Window dots are `term-line` gray, not traffic-light colors. xterm uses `src/lib/terminal-theme.ts`, which now matches the tokens. When the terminal has focus, add `shadow-glow` to the frame.

**Check list.** Rows are `rounded-md` with a 1 px border, icon left, label right.

| State   | Look                                                                                               |
| ------- | -------------------------------------------------------------------------------------------------- |
| Pending | `line` border, hollow circle in `faint`                                                            |
| Running | Spinner in `faint`, label in `muted`                                                               |
| Passed  | `success-200` border, green check pops, plays `animate-pass` once                                  |
| Failed  | `danger-200` border on `danger-50`, red cross pops, row shakes once, output fades in below in mono |

The header shows the eyebrow "Checks" and a mono counter "2 of 2". Rows tick one after the other, 140 ms apart (`style="--delay"`, `[animation-delay:var(--delay)]`).

**Verdict bar.** The player footer carries the result, once the last row has ticked. Pass: `success-50`, a bursting check, "All checks pass" over the XP count-up, and "Next exercise" (focused). Fail: `danger-50`, "Not yet" over "1 check left", a Hint button and Check again. While checks run, an indeterminate 2 px bar sits on its top edge. A reward card under the checks shows the level bar growing to the new total and the streak.

**Hints and solution.** Each hint is a `warning-50` card with a bulb, labelled "Hint N", and reveals with `animate-reveal`. One full-width button asks for the next one and shows its XP cost until the exercise is done. Before a pass, "Show solution" first asks in place ("0 XP instead of 20 XP") and offers the next hint instead. No dialog.

**Progress.** 6 px track in `subtle`, fill in `accent-500`. A course's own progress fills in its `--hue`. Lab time fills in `fg`, and turns `warning-500` under 60 minutes. Always `role="progressbar"` with `aria-valuenow`, `aria-valuemin`, `aria-valuemax`.

**Toasts.** Bottom right, `card shadow-md`, 360 px wide, `animate-fade-up` in. One line of text, one optional action. Success toasts lead with a green check, errors with a red cross. They stay until dismissed if they hold an action; otherwise 5 s. Use `role="status"` (or `alert` for errors).

## Motion

| Token             | Value                               | Use                            |
| ----------------- | ----------------------------------- | ------------------------------ |
| `--duration-fast` | 120 ms                              | Hover, press, color changes    |
| `--duration-base` | 200 ms                              | Enter and exit of small things |
| `--duration-slow` | 320 ms                              | Progress bars, panels          |
| `--ease-out`      | `cubic-bezier(0.22, 1, 0.36, 1)`    | Default                        |
| `--ease-in-out`   | `cubic-bezier(0.65, 0, 0.35, 1)`    | Loops                          |
| `--ease-spring`   | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Rewards only                   |

Micro-interactions, all CSS:

1. **Check passes** (`animate-pass` on the row, `burst` on the icon). The row flashes `success-50` and a green ring expands 8 px. Eight dots fly out of the check icon in 560 ms. Set `--burst-color` to change the dot color on dark.
2. **XP count-up** (`xp-count`). Set `style="--xp: 410"`. A registered `@property --xp` animates from 0 and prints through `counter()`. Pair it with a `sr-only` copy of the number, since screen readers skip generated content.
3. **Streak flame** (`animate-flame`). The flame sways 3° over 2.4 s while the streak is above zero.
4. **Lab booting** (`Flask loading`). Square bubbles rise through the flask and leave through the neck. The liquid level follows the boot steps.
5. **Cursor** (`animate-blink`). A block cursor after the `$ kubelab continue` prompt on the dashboard card.
6. **Terminal focus.** The player terminal gets a blue inset ring and inner glow while it holds focus (`focus-within`), over `--duration-base`.
7. **Hero playback.** `HeroWindow` types two real commands, runs the checks one by one with the burst, then shows "All checks pass +20 XP" and loops. Under reduced motion it renders the finished state once.
8. **Course progress.** A 2 px blue bar with a soft glow under the player top bar shows the position in the course.
9. **Page transitions.** A 200 ms cross-fade through `onNavigate` and the View Transitions API.
10. **Check fails** (`animate-shake`). The row moves 4 px side to side twice in 420 ms, then the output fades up.
11. **Reveal** (`animate-reveal`). Hints and the solution come in from a 6 px blur and 4 px below, in 420 ms.
12. **Grow** (`animate-grow`). A bar grows from `--from` to its width in 900 ms, used for the level bar after a pass.
13. **Working** (`animate-indeterminate`). A third-width bar slides across a track while the checks run.

All of these keep their first frame during `animation-delay` (`both`), so staggered rows start neutral and do not flash.

`prefers-reduced-motion: reduce` cuts every animation and transition to 0.01 ms and one iteration, with no delay. Final states still show (the XP number, the passed border). `HeroWindow` already skips its typing demo.

No animation library. CSS and a few lines of Svelte cover every case above. No new dependency (the display font in ADR 0006 was rejected and removed).

## Voice

KubeLab talks like a senior engineer pairing with you: plain, exact, a little dry.

- Say what happens, with the number. "Your lab boots in about a minute", not "Get started in no time".
- Name the thing. "Pod web has no endpoints", not "Something went wrong".
- Verbs on buttons, and the same verb everywhere for the same action: Start, Continue, Check, Stop.
- One joke per screen at most, and never in an error.
- No slogans, no "unlock", "seamless", "journey", "level up your skills". No exclamation marks.
- Sentence case. Short sentences. No em dashes.
- Units with a space and no abbreviation drift: "5 days", "3 h 40 min", "20 XP".
- Errors say what happened and what to do next, in that order.

Full before and after copy: `docs/design/copy.md`.

## Status: direction A, blue field

Jan picked direction A (`docs/design/directions/a-blue-field.png`). Rolled out:

- Landing hero is a full blue field with a white Bricolage headline and the animated player mock (`HeroPlayer`, from `directions/a5-player-mock.html`), cropped by the right edge. The header turns white over it.
- Canvas is white. Cards are blue-tinted fills (`bg-subtle`, `rounded-2xl`) without borders.
- Buttons are pills. Primary is blue.
- `eyebrow` is a blue sentence-case label, no mono. `badge` is a blue pill.
- Removed: `grid-dots`, `grain`, `glow-accent`, `HeroWindow`, `tile`, `pop-coral`.
- Pop color `pop-yellow` is for the XP pill, the flask and checkmarks on blue only.

Shots: `docs/design/shots/dirA-*.png`. ADR 0007 covers the font.

## Logo: the flask

`Flask.svelte` draws one solid flask in `currentColor` with a `pop-yellow` liquid. The square bubbles are its containers. A mask cuts them out, so they show whatever sits behind the flask.

- `Logo` pairs the flask (accent blue, white with `inverse`) with the Bricolage wordmark.
- `loading` lets the bubbles rise and leave through the neck. The glass never moves.
- `level` (0 to 1) sets the liquid height and animates when it changes. The player uses it for the boot steps.
- The favicon is the flask on a blue tile, without bubbles.

Studies, including the ready state (the liquid turns green and one container pops out): `docs/design/directions/logo-flask.html`.

## Rollout status

Round 2 screenshots: `docs/design/shots/round2-before-*.png` (blue accent, before the bold pass) and `after-*.png` (now).

Accent: the project kept the v2 blue over the green proposal. Accent tokens use the v2 scale in light, with a matching lighter scale in dark. Success stays green.

The system now covers every page on `design/system`. Screenshots of rolled-out pages: `docs/design/shots/rollout-*.png`.

Done:

- App top bar: streak and level are mono chips (`Lvl 3`) instead of colored pills. The account menu fades up.
- Course page: badges, mono module eyebrows (`MODULE 01`), blue progress fill.
- Billing and team: 6 px progress bars in `accent-500`.
- Danger buttons use the new `btn-danger` utility (5 places).
- Landing sections share one rhythm (`py-16`, `md:py-24`). The final call to action is a dark band with the dot grid. Course tags are badges.
- Pricing hero uses the masked dot grid and the new headline.
- Auth side panel uses the dot grid and new copy. Login and signup copy follow `copy.md`.
- Player copy: hours as "3 h 40 min left", "All checks pass", "Booting your lab", reconnect and queue messages.
- Feedback widget chips and outline color follow the tokens.
- `tracking-tight` removed everywhere, since the type scale sets tracking.
- `sky-*` tokens and the `sky` utility are deleted.
- Page transitions: a 200 ms cross-fade through `onNavigate` and the View Transitions API, skipped under reduced motion.

Still open:

- **Dark mode** stays opt-in. Remaining hardcoded colors: `text-white` on danger buttons and `bg-black/30` in `AuthShell`. Both are fine in dark too, so the next step is a theme switch in settings that sets `data-theme` on `<html>`, then a pass over every page in dark.
- **Toasts** have no component yet. Build one to the spec above when the first toast is needed.
- **"Price at launch"** copy is unchanged. A promise about launch prices is a business decision.

## Handoff to the main session

Done on branch `design/system`:

- Tokens in `layout.css`. Same names, new values. Every page already looks closer to the system.
- New utilities: `btn-accent`, `btn-lg`, `eyebrow`, `badge`, `xp-count`, `grid-dots`, motion tokens and keyframes.
- Restyled: landing hero, `HeroWindow`, dashboard, `CourseCard`, player (top bar pill, check list, section labels, terminal tab, boot bar), xterm theme.
- Prettier reordered one class string each in `pricing`, `admin/users`, `settings/account` and `teach/[id]`. No visual change.

Roll out to every other page, in this order:

1. **Remove pills.** Replace `rounded-full` chips for level, track, streak and tags with `badge`. Keep `rounded-full` for status dots, status pills and avatars. Start with the app top bar in `app/+layout.svelte`.
2. **Labels.** Replace uppercase tracked labels and bold 14 px section labels with `eyebrow`. Counters and timers become `font-mono tabular-nums`.
3. **Buttons.** Use `btn-lg` instead of `btn-primary px-6 py-3 text-base`. Use `btn-accent` only for the success follow-up.
4. **Cards.** Drop `shadow-*` from static cards and `hover:shadow-lg` from links. Use `hover:border-line-strong`.
5. **Remaining landing sections, pricing and auth.** Apply the copy in `copy.md`. Replace the `sky` backgrounds (now a plain canvas alias) with the masked `grid-dots` treatment or nothing. Then delete the `sky-*` tokens and the `sky` utility.
6. **Toasts and the terminal focus glow** as specced above. Neither exists as a component yet.
7. **Dark mode.** Find hardcoded `bg-white`, `text-white` and hex values first. Once each page uses only tokens, set `data-theme` on `<html>` from `prefers-color-scheme` plus a user setting. Until then dark stays opt-in, because the hardcoded whites would break.
8. **Page transitions** with `onNavigate` in the root layout, behind the reduced-motion check.

Not verified: dark mode on any real page, and the player check animation against a live gateway (the screenshot run had no gateway on its port).
