DROP TABLE "two_factor" CASCADE;--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "two_factor_enabled";--> statement-breakpoint
-- No passwords any more (ADR 0011): the hashes go, and so do held sign-up passwords and trusted browsers.
DELETE FROM "account" WHERE "provider_id" = 'credential';--> statement-breakpoint
DELETE FROM "verification" WHERE "identifier" LIKE 'signup-password-%' OR "identifier" LIKE 'trust-device-%' OR "identifier" LIKE 'passkey-code-%' OR "identifier" LIKE 'code-fail-%';
