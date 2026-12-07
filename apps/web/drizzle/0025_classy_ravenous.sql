CREATE TABLE "server_error" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"route" text NOT NULL,
	"status" integer NOT NULL,
	"name" text NOT NULL,
	"message" text NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"first_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "server_error_kind" ON "server_error" USING btree ("route","status","name","message");--> statement-breakpoint
CREATE INDEX "server_error_last_seen" ON "server_error" USING btree ("last_seen");