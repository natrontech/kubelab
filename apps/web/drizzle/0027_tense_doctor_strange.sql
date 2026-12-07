CREATE TABLE "lab_flag" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"environment_id" uuid NOT NULL,
	"vm_id" uuid NOT NULL,
	"ip" text,
	"rule" text NOT NULL,
	"severity" text NOT NULL,
	"evidence" text NOT NULL,
	"names" text[] DEFAULT '{}' NOT NULL,
	"n" bigint DEFAULT 0 NOT NULL,
	"first_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"dismissed_at" timestamp with time zone,
	"dismissed_by" text
);
--> statement-breakpoint
ALTER TABLE "vm" ADD COLUMN "traffic" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "lab_flag_env_rule" ON "lab_flag" USING btree ("environment_id","rule");--> statement-breakpoint
CREATE INDEX "lab_flag_user" ON "lab_flag" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "lab_flag_last_seen" ON "lab_flag" USING btree ("last_seen");