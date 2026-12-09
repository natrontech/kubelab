# 0011: Passwordless sign-in with passkeys, email codes and GitHub

- Status: accepted
- Date: 2026-12-04, revised 2026-12-07 and 2026-12-09
- Extends: 0002 (stack: Better Auth)

## Context

The first version of this decision kept passwords and added TOTP two-factor for admins. That meant a password field on sign-up, a reset flow, an authenticator app, backup codes, trusted browsers and a support process for lost codes. Learners who signed up with a password still signed in by email or GitHub most of the time.

Better Auth ships everything a passwordless setup needs: `@better-auth/passkey`, `emailOTP`, `magicLink` and social providers.

## Decision

### 1. No passwords

- Nobody has a password. Better Auth's password endpoints are in `disabledPaths`, and the migration `0022_passwordless` deleted the stored hashes. There is no reset flow and no TOTP.
- Sign-in: a passkey, GitHub (and Google, if configured), a 6-digit code by email, or a link by email. The login page opens on the email code.
- Sign-up: name, email, terms and the captcha. The confirmation mail holds a 6-digit code and a link. The code confirms on the device that signed up, the link on any device.

### 2. Passkeys

- A passkey signs in on its own. Registration requires a discoverable credential and user verification (`residentKey: required`, `userVerification: required`), so the device checks a fingerprint, face or PIN.
- The login page has a "Sign in with a passkey" button and WebAuthn conditional UI on the email field (`autocomplete="username webauthn"`).
- Settings, Security: add, rename and remove passkeys. Adding one needs a sign-in from the last 10 minutes, so a stolen session alone cannot add a lasting way in.
- `rpID` and the expected origin come from `ORIGIN`. Dev (`localhost:5173`), kind (`localhost:30080`) and production each get their own relying party. A passkey made on one does not work on another. Changing the production host invalidates every passkey, so the host stays fixed.

### 3. Email codes and links

- `emailOTP` and `magicLink` with `disableSignUp`: they sign in existing accounts only. Codes have six digits, last five minutes, allow three tries and are stored hashed. One IP may send 30 a minute, so a class behind one NAT signs in at once. One inbox gets at most 5 codes an hour per network and 30 in all, and takes at most 10 wrong codes an hour from any network. Only sign-in codes are sent. Unknown addresses get no mail, and the answer does not wait for the mail, so its timing does not reveal whether an account exists.
- Every auth mail is capped at 5 an hour per network and 30 per inbox.
- All confirmation mails together have no cap: a cap would let one attacker close sign-up for everyone. Past 100 an hour the admins get an alert, at most one an hour.
- A code or link to an unconfirmed account confirms it. Whatever reached the account before the owner proved the mailbox goes: provider accounts, passkeys and sessions.

### 4. Admins

- An admin without a passkey signs in with an email code or link, never with a social account alone. `/admin` redirects to Settings, Security until a passkey exists, and `requireAdmin` checks it again on every admin page and action. Site-admin power on workshop pages needs a passkey too.
- An admin with a passkey signs in only with it (`src/lib/mfa.ts`). A session hook allows a fixed list of auth paths for admins and refuses every other one, also from plugins added later. A refused social sign-in does not link the provider either.
- An admin's new passkey ends the admin's other sessions: they proved only the mailbox. Admins cannot remove their last passkey.
- Making a user an admin ends that user's sessions.
- An impersonating admin only looks. Every write answers 403 except stopping the impersonation and signing out, and the auth API answers only `get-session`. The impersonation session ends after one hour, also when Better Auth would refresh it.

### 5. Recovery

- Learners: a lost passkey or GitHub account costs nothing. An email code still signs in.
- Admins: another admin signs in, or support deletes the admin's passkey rows after an identity check. The admin then signs in by email and adds a new passkey. The From address of a support mail is no proof: anyone can forge it, and `/admin/support` says so.

### 6. Changing the address

- Settings, Account: the learner enters a new address and types the code sent there. No code goes to the old address: a learner whose old mailbox is gone could never move.
- Sending the code needs a sign-in from the last 10 minutes, like adding a passkey. A throwaway domain is refused. Codes are capped at 5 an hour and 10 a day per account and 10 an hour per network, on top of the per-inbox caps of sign-in mail. Admins, unconfirmed accounts and impersonation sessions cannot change the address.
- An address another account has gets the same answer and no mail. Every failed code gets the same status and body, so a taken address looks like a free one. The timing differs by a few database queries; the caps above limit such probes to 10 a day per account.
- After the change, every other session ends, the old address gets a notice with the account ID and replies going to support, and the Stripe customer gets the new address. Passkeys and provider accounts stay. A change runs neither the claim of a confirmation nor the welcome mail.

## Consequences

- The mailbox is the root of every learner account. Whoever controls it can sign in. Passkeys add a faster way, not a stronger one, for learners.
- An admin account is as strong as its passkey once it has one. Until then it rests on the mailbox, so every admin adds one at the first sign-in (launch runbook, step 8).
- The demo seed's admin signs in by email and adds a passkey before `/admin` opens. The e2e suite signs in through a database session (`e2e/helpers.ts`) and gives its admin a passkey row.
- Better Auth's `/admin/update-user` writes any user field and skips these rules, so it returns 404. `/admin/set-role` takes only `admin` or `user`.
