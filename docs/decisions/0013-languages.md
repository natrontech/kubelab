# 0013: English and German with Paraglide

- Status: proposed
- Date: 2026-12-05

## Context

Every page is in English. KubeLab is made in Switzerland, and many trainers and learners here prefer German. Search engines also rank a German page better for German queries.

The frontend rule so far: copy is plain English in the component, German comes later with Paraglide. This record sets how.

## Decision

### Two languages

English is the base language. German is the second: Swiss Standard German, `ss` instead of `ß`, and "du". No other languages. A third one needs a new record.

Courses, exercises, checks and the terminal stay English. That is the language of `kubectl`, the docs and the exams. A German page shows English course titles and exercise text.

### Paraglide JS 3

[Paraglide JS](https://paraglidejs.com/sveltekit) compiles messages to typed functions at build time: `m.pricing_title()`. A typo is a type error, unused messages are dropped from the bundle, and nothing loads at runtime. Its guide targets SvelteKit 3.

We rejected:

- svelte-i18n: loads dictionaries at runtime and has no types for keys.
- Our own dictionaries: fine for twenty strings, but we would rebuild plurals, parameters and the URL handling below.

Messages live in `apps/web/messages/en.json` and `de.json`, with keys by page (`landing_hero_title`, `pricing_free_note`). German is written from scratch to the writing rules, not translated sentence by sentence.

### URLs

- English stays at `/`, `/pricing`, `/courses/…`. No existing link breaks.
- German lives under `/de`: `/de`, `/de/pricing`, `/de/courses/…`.
- The URL alone decides the language (`strategy: ['url', 'baseLocale']`). No redirect by `Accept-Language`: search crawlers send none, and a redirect would hide a page from them.
- A language link in the header and the footer switches between the two URLs of the same page.

`src/hooks.ts` gets a `reroute` that strips `/de`, so both URLs use the same route files. `hooks.server.ts` runs the Paraglide middleware first and sets `<html lang>` through `%lang%` in `app.html`.

### Search

- Every public page links its other language with `<link rel="alternate" hreflang>`, plus `x-default` for English. The `Seo` component builds these from the current path.
- The canonical link points to the page's own language.
- `sitemap.xml` lists both URLs of each public page, each with its alternates.

### Order of work

1. Public pages: landing, pricing, workshops, newsletter, courses list, course pages, help index, error page. Header and footer.
2. Sign-up, sign-in and the emails they send. Users get a `locale` column, set at sign-up from the page language.
3. The learner app and settings.
4. Legal texts. A German privacy policy and terms are legal texts, so they go to Jan as drafts. Until then `/de/legal/…` shows the English text with a German note.

Each step is its own pull request. Admin pages stay English.

### Checks

- A unit test fails when a key in `en.json` is missing in `de.json`.
- The a11y e2e runs on the German pages too, and an e2e checks `<html lang="de">` and the hreflang links.

## Consequences

- Every internal link on a translated page goes through `localizeHref`, or a German reader lands on the English page. Untranslated app links stay plain until step 3.
- Copy changes now touch two files. A pull request that changes English copy updates German in the same change, or the key test fails.
- Paraglide's docs do not name Vite 8. The first pull request proves the build, dev server and tests on our versions before any copy moves.
