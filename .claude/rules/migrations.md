---
paths:
  - "apps/web/src/lib/server/db/**"
  - "apps/web/drizzle/**"
---
- Drizzle owns the schema. Change `schema.ts`, then `pnpm --filter web db:generate`. Never hand-edit a committed migration.
- Migrations must be backward compatible with the running version (expand, deploy, contract).
- Go reads and writes the lab tables (`environment`, `vm`, `pool_reservation`) with plain SQL in `services/lab/internal`. Renaming a column there breaks the lab plane: grep `services/lab` first.
