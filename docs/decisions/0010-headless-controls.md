# 0010: bits-ui for selects, comboboxes and date fields

Status: accepted

## Context

Native `<select>` and `<input type="datetime-local">` render with the browser's own chrome. They ignore our tokens, differ between Chrome, Safari and Firefox, and the date popup cannot be styled at all. The owner asked for shadcn-style controls everywhere instead.

## Decision

Use bits-ui (headless, Svelte 5) as the base, with `@internationalized/date` for date values. shadcn-svelte is a copy-paste layer over bits-ui. We skip its CLI and write three small components in its style with our own tokens: `Select`, `Combobox` and `DateTimeField` in `apps/web/src/lib/components/`. Number inputs become text inputs with `inputmode="numeric"`.

## Consequences

Two runtime dependencies. bits-ui brings keyboard handling, focus management and ARIA roles, which we would otherwise have to write and test by hand. Each component submits through a hidden input, so form actions and validation stay as they were. The controls need JavaScript. Without it the select trigger and the date segments do nothing, so the affected forms (teach, settings, admin support) now depend on hydration like the rest of the app.
