-- Sign-up no longer stores a password before the address is confirmed from the same
-- browser (pending-password.ts). Passwords that older sign-ups left on unconfirmed
-- accounts are unproven: whoever signed up first may not own the address.
DELETE FROM "account" WHERE "provider_id" = 'credential' AND "user_id" IN (SELECT "id" FROM "user" WHERE "email_verified" = false);
