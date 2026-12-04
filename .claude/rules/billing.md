---
paths:
  - "apps/web/src/lib/server/billing/**"
  - "apps/web/src/routes/api/stripe/**"
---
- Entitlements are derived on the server from Stripe webhooks. Never trust a price, plan or quantity sent by the client.
- Verify webhook signatures. Handle every event idempotently by event id.
- Plans and limits live in `apps/web/src/lib/plans.ts`. Prices are Stripe lookup keys, not amounts in code.
- Test mode only. Live keys and refunds belong to the owner.
