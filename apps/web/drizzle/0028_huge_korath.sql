CREATE TABLE "pool_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"size" text NOT NULL,
	"action" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"idle" integer NOT NULL,
	"busy" integer NOT NULL,
	"target" integer NOT NULL,
	"lambda" real NOT NULL,
	"reserved" integer NOT NULL,
	"min_pool" integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX "pool_log_at" ON "pool_log" USING btree ("at");