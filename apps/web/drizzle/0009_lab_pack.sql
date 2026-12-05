CREATE TABLE "lab_pack" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"minutes" integer NOT NULL,
	"bought_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "environment" ADD COLUMN "plan_left" integer;--> statement-breakpoint
ALTER TABLE "environment" ADD COLUMN "plan_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lab_pack" ADD CONSTRAINT "lab_pack_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lab_pack_user" ON "lab_pack" USING btree ("user_id","bought_at");--> statement-breakpoint
-- Packs bought before this migration lived in setting as 'lab_pack:<user>:<YYYY-MM>:<session>'.
INSERT INTO "lab_pack" ("id", "user_id", "minutes", "bought_at", "expires_at")
SELECT split_part(s.key, ':', 4), split_part(s.key, ':', 2), s.value::int, s.updated_at, s.updated_at + interval '365 days'
FROM "setting" s JOIN "user" u ON u.id = split_part(s.key, ':', 2)
WHERE starts_with(s.key, 'lab_pack:')
ON CONFLICT DO NOTHING;--> statement-breakpoint
DELETE FROM "setting" WHERE starts_with("key", 'lab_pack:');
