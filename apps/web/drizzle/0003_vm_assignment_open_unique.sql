DROP INDEX "vm_assignment_open";--> statement-breakpoint
CREATE UNIQUE INDEX "vm_assignment_open" ON "vm_assignment" USING btree ("environment_id") WHERE "vm_assignment"."ended_at" IS NULL;