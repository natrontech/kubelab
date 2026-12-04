# 0007: Bricolage Grotesque for headings

Status: accepted

## Context

The first look read as a generic AI template: serif accent, hairline cards, dot grids, mono labels. Three hero directions were mocked in `docs/design/directions/`. The owner picked A, the blue field.

## Decision

Headings (`h1` to `h3`), the logo and tiles use Bricolage Grotesque Variable from `@fontsource-variable/bricolage-grotesque`, self-hosted. Inter stays for UI text, JetBrains Mono for machine output.

## Consequences

One more font file (variable, latin subset loads on demand). Display type now has its own character without a serif.
