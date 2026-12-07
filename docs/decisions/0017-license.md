# 0017: Functional Source License for code, CC BY-NC-SA for content

Status: accepted (2026-12-05)

Renumbered from 0014 on 2026-12-06: another ADR had the same number.

## Context

The repository was Apache 2.0. Anyone could run KubeLab as a competing hosted service without giving anything back. AGPL-3.0 would only make them publish their changes; it would not stop the competing service.

## Decision

- Code: FSL-1.1-ALv2 (`LICENSE.md`). Any use except a competing product or service. Each release becomes Apache 2.0 two years after it ships.
- Exercises in `content/`: CC BY-NC-SA 4.0 (`content/LICENSE`).
- Code released before this change stays Apache 2.0.

## Consequences

- KubeLab is "source available", not "open source" in the OSI sense. Copy says so.
- Contributions need agreement to the new license. Earlier contributors' Apache code remains Apache.
- Private content packs keep their own terms.
