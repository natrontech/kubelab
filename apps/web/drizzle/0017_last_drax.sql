CREATE INDEX "event_user" ON "event" USING btree ("user_id","created_at");--> statement-breakpoint
UPDATE "user_pref" SET "timezone" = 'UTC' WHERE "timezone" NOT IN (SELECT "name" FROM pg_timezone_names);
