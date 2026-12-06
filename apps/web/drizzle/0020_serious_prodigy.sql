-- Double clicks left duplicate open requests: keep the oldest open, resolve the rest.
UPDATE "help_request" h SET "status" = 'resolved', "resolved_at" = now()
WHERE h."status" = 'open' AND EXISTS (
	SELECT 1 FROM "help_request" o WHERE o."status" = 'open' AND o."workshop_id" = h."workshop_id"
	AND o."user_id" = h."user_id" AND o."exercise_id" = h."exercise_id" AND o."kind" = h."kind"
	AND (o."created_at", o."id") < (h."created_at", h."id"));--> statement-breakpoint
CREATE UNIQUE INDEX "help_request_open" ON "help_request" USING btree ("workshop_id","user_id","exercise_id","kind") WHERE status = 'open';