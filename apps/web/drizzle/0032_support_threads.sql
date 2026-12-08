CREATE TABLE "support_reply" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"message_id" uuid NOT NULL,
	"staff" boolean NOT NULL,
	"user_id" text,
	"text" text NOT NULL,
	"mailed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "support_message" ADD COLUMN "source" text DEFAULT 'mail' NOT NULL;--> statement-breakpoint
ALTER TABLE "support_message" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "support_message" ADD COLUMN "context" jsonb;--> statement-breakpoint
ALTER TABLE "support_message" ADD COLUMN "seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "support_reply" ADD CONSTRAINT "support_reply_message_id_support_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."support_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "support_reply_message" ON "support_reply" USING btree ("message_id","created_at");--> statement-breakpoint
CREATE INDEX "support_message_user" ON "support_message" USING btree ("user_id","created_at");