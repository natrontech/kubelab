# 0006: Display typeface

- Status: rejected
- Date: 2026-12-04

## Problem

Inter for headlines and UI made KubeLab look like every other Tailwind SaaS. The redesign was judged "super generic". Headlines need a voice of their own.

## Outcome

Rejected after review: the serif italic next to hairline cards read as a generic AI-designed template. The font and its utilities are removed. A new visual direction is being chosen instead.

## Original proposal

Add `@fontsource/instrument-serif` (OFL, regular and italic, latin subset, about 25 kB per style) as `--font-display`. Use it only for the one emphasised word or phrase in a marketing headline and in large dashboard numbers, always italic, always next to Inter. Body, UI and code stay Inter and JetBrains Mono.

## Why this one

- A serif italic next to a grotesk and a mono reads as editorial and owned. Dev-tool sites that stand out (Frontify, incident.io) use the same pairing.
- Self-hosted through Fontsource, like Inter and JetBrains Mono. No request to a font CDN, no tracking.
- One weight in two styles keeps the payload small.

## Alternatives

- A condensed grotesk (Shopify Editions style): loud, but it fights the mono for attention in the terminal.
- Inter Display or a heavier Inter weight: still generic.
- No new font: the status quo that was rejected.

## Consequences

`font-display` is a design token. Using it outside headlines and hero numbers is a review finding.
