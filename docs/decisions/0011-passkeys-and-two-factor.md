# 0011: Passkeys, two-factor sign-in and email codes

- Status: accepted
- Date: 2026-12-04
- Extends: 0002 (stack: Better Auth)

## Context

Learners sign in with a password, an email link or GitHub and Google. Admins reach `/admin`, which shows the fleet and every user. A leaked admin password is enough today. Learners also asked for a sign-in that needs neither a password nor a trip to the mailbox.

Better Auth ships plugins for all three: `@better-auth/passkey`, `twoFactor` and `emailOTP`. Its `twoFactor` plugin asks for the second factor only after a password sign-in. Email links, email codes and social sign-in create a session without it.

## Decision

### 1. Passkeys

- A passkey signs in on its own and counts as both factors. Registration requires a discoverable credential and user verification (`residentKey: required`, `userVerification: required`), so the device checks a fingerprint, face or PIN.
- The login page has a "Sign in with a passkey" button and WebAuthn conditional UI on the email field (`autocomplete="username webauthn"`).
- Settings, Security: add, rename and remove passkeys. Adding one needs a sign-in from the last day.
- `rpID` and the expected origin come from `ORIGIN`. Dev (`localhost:5173`), kind (`localhost:30080`) and production each get their own relying party. A passkey made on one does not work on another. Changing the production host invalidates every passkey, so the host stays fixed.

### 2. Two-factor sign-in

- TOTP from an authenticator app plus ten single-use backup codes. Settings shows a QR code (rendered with `uqr`, no other QR library), checks one code before it turns on and shows the backup codes once.
- Turning it on asks for the password. Accounts without a password set one first or use a passkey.
- Turning it off asks for the password and a current code or a backup code. A stolen session plus a leaked password cannot strip it. Admins cannot turn it off.
- The enrollment step lists the account's passkeys with their dates. A passkey added earlier by an email-only session would count as both factors, so the user removes any they do not know.
- With two-factor on, adding a passkey needs a code too. Otherwise a stolen session alone could add a passkey and keep both factors.
- Better Auth locks only sign-in attempts. Code checks for a signed-in user (turning two-factor off, adding a passkey) allow 10 wrong codes per user in 15 minutes. With two-factor on, a session cannot call the verify endpoints directly.
- With two-factor on, only two paths sign in: password plus code, or a passkey. A session hook allows a fixed list of auth paths for these accounts and refuses every other one, also from plugins added later (`src/lib/mfa.ts`). Redirect flows land on `/login` with an explanation; the email code form shows it inline. A refused social sign-in does not link the provider either.
- Turning two-factor on ends every other session and forgets every trusted browser. Turning it off or resetting the password forgets trusted browsers too, and a password reset ends all sessions.
- "Trust this browser for 30 days" skips the code on that browser. Admins never get a trusted browser. A role change and every admin password sign-in forget the old ones.
- An impersonating admin only looks. Every write answers 403 except stopping the impersonation and signing out, and the auth API answers only `get-session`. So no sign-in method, OAuth token, setting, team or bill changes. The impersonation session ends after one hour, also when Better Auth would refresh it.

### 3. Admins

- Optional for learners, required for admins. An admin without two-factor is redirected from `/admin` to Settings, Security, and Better Auth's admin API answers 403. `requireAdmin` checks it again on every admin page and action.
- An admin without two-factor signs in with an email code or link, not with the password or a social account alone. So a leaked password cannot enroll an attacker's authenticator: enrolling needs the mailbox and the password.
- Making a user an admin ends that user's sessions. A session from before could rest on the password alone.
- Together with section 2, an admin session always proves two factors. Site-admin power on workshop pages needs two-factor too.

### 4. Email codes

- `emailOTP` with `disableSignUp`: a code signs in existing accounts only. Six digits, five minutes, three tries, stored hashed. Sending is limited to three per minute per IP. The answer does not wait for the mail, so its timing does not reveal whether an account exists.
- Only the sign-in flow is on. The plugin's email verification, password reset and email change endpoints are in `disabledPaths`.

### 5. Sign-up

Unchanged: only the sign-up form action creates accounts (ALTCHA, disposable mail block). `/sign-up/email` stays disabled, and magic link, email code and passkeys run with sign-up off.

### 6. Recovery

- Lost authenticator: a backup code signs in once in its place.
- Lost backup codes too: write to support. A password reset by email does not remove two-factor, so a stolen mailbox alone does not open the account.
- Support resets two-factor only after an identity check, because these requests are a social-engineering target. The From address of a support mail is no proof: anyone can forge it, and `/admin/support` says so. Steps: delete the user's `two_factor` row, set `two_factor_enabled` to false, delete their `trust-device-*` rows in `verification` and their sessions.
- Lost passkey: any other sign-in method still works. Learners always have email links unless two-factor is on.

## Consequences

- Admins of the demo seed must turn on two-factor before they open `/admin`.
- Users who turn on two-factor lose email link and social sign-in until they turn it off. The settings page says so before they start.
- Support needs a manual, identity-checked process to reset two-factor. Until then it runs through the database by hand.
- Better Auth's `/admin/update-user` writes any user field and skips these rules, so it returns 404. `/admin/set-role` takes only `admin` or `user`.
