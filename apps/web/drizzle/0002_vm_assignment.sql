CREATE TABLE "vm_assignment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"environment_id" uuid NOT NULL,
	"vm_id" uuid NOT NULL,
	"ip" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "vm_assignment_started" ON "vm_assignment" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "vm_assignment_open" ON "vm_assignment" USING btree ("environment_id") WHERE "vm_assignment"."ended_at" IS NULL;