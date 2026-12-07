ALTER TABLE "lab_flag" ADD COLUMN "names" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "lab_flag" ADD COLUMN "n" bigint DEFAULT 0 NOT NULL;