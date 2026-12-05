ALTER TABLE "lab_pack" ADD COLUMN "payment_intent" text;--> statement-breakpoint
-- A pack webhook that an old web pod handled during the 0009 rollout wrote a setting row. Move it.
INSERT INTO "lab_pack" ("id", "user_id", "minutes", "bought_at", "expires_at")
SELECT split_part(s.key, ':', 4), split_part(s.key, ':', 2), s.value::int, s.updated_at, s.updated_at + interval '365 days'
FROM "setting" s JOIN "user" u ON u.id = split_part(s.key, ':', 2)
WHERE starts_with(s.key, 'lab_pack:')
ON CONFLICT DO NOTHING;--> statement-breakpoint
DELETE FROM "setting" WHERE starts_with("key", 'lab_pack:');
