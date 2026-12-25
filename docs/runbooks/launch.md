# Launch

The switch from the legacy site to KubeLab 2.0. Work top to bottom. Each step names its proof. The owner does the steps marked **owner**.

## 1. Before the day

| Check | Proof |
|---|---|
| CI is green on `main` | the latest run on GitHub Actions |
| Every exercise passes in a real environment | `make content-test`, or the CI run of the last content change (the nightly run) |
| The golden paths pass | `make e2e` (sign-up, email, lab, check, XP, workshop, sign-in methods, network loss, exams, admin, mail) |
| The learner snapshot has the current agent | `hcloud image list -t snapshot -l kubelab/image=env` shows a build from the release commit |
| A real VM runs an exercise | `make platform-test` on the dev node, then `make platform-down` |
| Load holds | `make load-test` (see platform.md, "Load test") |
| Backups restore | the restore in platform.md, "Restore Postgres", done once on the production node, with the row count compared |
| Security review | a `security-reviewer` run on the release diff with no open high finding |
| Legal texts final | no draft banner on `/legal/*` (removed 2026-12-05); the open points in the ops repo's STATUS are settled before live Stripe (**owner**) |
| Prices final | `pricing.json` in the private ops repo matches Stripe (**owner**) |

## 2. Accounts and keys (owner)

- Stripe: `apps/web/scripts/stripe-setup.ts` creates the products, the five prices from `pricing.json`, two portal configurations (billing with cancel at period end, and Team seat changes) and the webhook. Save the portal settings once in the dashboard, so a default exists. Then run the script with a test key, then with the live key and `CONFIRM=live`; the usage is in its header. More seats are charged at once, fewer seats take effect at renewal, and a team keeps Team for as many members as it has seats. It writes the webhook secret to `WEBHOOK_SECRET_FILE`. The test run also creates a webhook in the sandbox for the same origin: delete that one in the sandbox's Dashboard once production runs on the live key. Production answers 400 to events it did not sign, and Stripe mails about the failing endpoint until it disables it. Then put the secret key and the webhook secret into the `kubelab-web` Secret, and delete the file. Promotion codes in the dashboard work on Pro only; Team, Exam Pass and hour packs take none. Every coupon sets "Apply to specific products" to the Pro product. A dispute ends an hour pack or Exam Pass when it opens, and a Pro or Team subscription only when it is lost. If we win a pack or pass dispute, grant it again by hand.
- Narrowed Free: it starts when `PRICING` has `week.once` and `FREE_NARROW_FROM` is set in the `kubelab-web` Secret. Accounts created from that day, midnight UTC, get the free modules at the start of each course; older accounts keep the beginner courses for good. Visitors see the narrowed courses from that day. Set the day the Week Pass goes live or later, never earlier: an earlier day narrows learners who signed up under the old Free.
- Stripe dashboard, once per account (the sandbox has it): Branding with `assets/stripe-icon.png` and `assets/stripe-logo.png`, brand color `#ffffff`, accent `#2557d6`. Invoice numbers sequential for the account, prefix `KUBELAB`. Customer emails for successful payments and refunds, and subscription emails for expiring cards and failed card payments; the app sends only the purchase confirmation with the terms and the withdrawal receipt. Public details (name KubeLab, support address, statement descriptor `KUBELAB`) come with the account activation. The terms of service URL `https://kubelab.ch/legal/terms` and the privacy policy URL `https://kubelab.ch/legal/privacy` go into Public details too: Checkout's required terms checkbox needs the terms URL.
- Managed Payments, once per account (Settings, Managed Payments): Link, LLC, a Stripe company, sells as merchant of record and handles VAT, so the account needs no Stripe Tax. Every product carries the tax code `txcd_20060058` (web-based self-study training), which the setup script sets. The wizard asks for a product before the script has run: a placeholder with metadata `kubelab=managed-payments-wizard-placeholder` is fine, archive it once the script has created the real products. Then set `STRIPE_MANAGED_PAYMENTS=true` in the `kubelab-web` Secret. Checkout then refuses custom text, so the request to start at once is a required checkbox on our review page `/app/checkout`; the server refuses a Pro, Exam Pass or hour pack checkout without it and stores the time as `start_now` in the session metadata. Link may refund a payment on its own under its buyer terms. A full refund ends an hour pack or Exam Pass through `charge.refunded`.
- Resend: domain verified, an inbound route for the support address, the webhook secret (`RESEND_WEBHOOK_SECRET`) and one API key with full access (`RESEND_API_KEY`). The app sends all mail through Resend's HTTPS API with it and reads received mail; no SMTP.
- Hetzner: the two production projects and their hcloud contexts (platform.md, "Production bootstrap").
- A GitHub OAuth app with the production callback URL `https://kubelab.ch/api/auth/callback/github`. Sign-in with GitHub only; other single sign-on comes with enterprise customers.
- The age key for the platform Secrets.
- Optional, not for launch: a Docker Hub account for the registry mirror. The mirror takes Docker Hub images from Google's cache `mirror.gcr.io` first and reaches Docker Hub only for images the cache lacks. Add the account when the mirror's log shows Docker Hub answering 429: one in no organization, with a "Public Repo Read-only" access token in the `kubelab-mirror-hub` Secret (platform.md, "Secrets"). A token that reads private repositories would let every learner pull them.
- Plausible: the site, the goals `Start free`, `Choose plan`, `Sign up`, `Email verified`, `First lab`, `First check passed`, `Upgrade`, `Buy hours`, `Share certificate` and `Copy invite link`, and the custom properties `position`, `plan`, `method` and `via`. The names are in `apps/web/src/lib/goals.ts` and the `plausible-event-name` classes. The prod deploy sets `PUBLIC_PLAUSIBLE_DOMAIN` to `kubelab.ch`, so the site in Plausible needs that name.

## 3. The day

1. `make release`. It tags the next CalVer version (`26.12.1`, then `26.12.2`; a new month starts at `.1`). Wait for the release workflow: images in GHCR, release notes on GitHub. The first release creates the packages `kubelab-web`, `kubelab-lab`, `kubelab-env` and `kubelab-demo` as private: make each public (package settings, "Change visibility") (**owner**). The node pulls without a login, and the prod deploy stops before the apply until it can.
2. Prepend the release notes to `CHANGELOG.md` and rename "Unreleased".
3. `make snapshot VERSION=26.12.1` in the labs project. Note the snapshot id.
4. `make platform-up ENV=prod` once. It prints the node's addresses.
5. DNS for the apex, `gateway` and `mirror` to the platform node, as platform.md "Production bootstrap" step 4 lists (**owner**). Keep the old record's TTL low the day before. The certificates and the smoke checks of the next step need it. The platform has no route or certificate for `www`: leave its record as it is.
6. Create namespace `kubelab` and apply the Secrets from sops (platform.md, "Secrets"). Then `make deploy ENV=prod VERSION=26.12.1 HCLOUD_IMAGE=<id> CONFIRM=prod`. All smoke checks pass. A `WARN` on archiving or backups does not roll back, and needs a look the same day.
7. Sign up with a real address, confirm it, finish the first exercise, buy Pro with a real card, refund it in Stripe (**owner**).
8. Every admin signs in with an email code and adds a passkey at once (ADR 0011). Then `SELECT email FROM "user" u WHERE role = 'admin' AND NOT EXISTS (SELECT 1 FROM passkey p WHERE p.user_id = u.id)` returns no rows.
9. The rate limits see client addresses. One address gets at most 5 sign-in codes an hour for one inbox, and a client's own `X-Forwarded-For` must not change that:

   ```bash
   for fam in -4 -6; do for xff in 203.0.113.1 198.51.100.2 192.0.2.3 203.0.113.4 198.51.100.5 '192.0.2.6, 203.0.113.7'; do
     curl $fam -s -m 10 -o /dev/null -w "$fam %{remote_ip} %{http_code}\n" -X POST https://kubelab.ch/api/auth/email-otp/send-verification-otp \
       -H 'content-type: application/json' -H 'origin: https://kubelab.ch' -H "x-forwarded-for: $xff" \
       --data '{"email":"probe-nobody@example.test","type":"sign-in"}'
   done; done
   ```

   Proof: each family answers `200 200 200 200 200 429`, and the `-6` lines show an IPv6 address, not `::ffff:`. A `200` in sixth place means Traefik trusts the client's header. Run it once: the count lasts an hour. A `-6` run that starts with `429` means both families share one bucket: the app sees no client address and logs "Rate limiting could not determine a client IP".
10. `main` fast-forwards to v2 (done 2026-12-07; the old `main` is the tag `legacy-final`). GitHub runs schedules only on the default branch, so the nightly content run and the Tuesday maintenance run start from here.

## 4. Rollback

- App: `make deploy ENV=prod VERSION=<previous> HCLOUD_IMAGE=<previous id> CONFIRM=prod`. Most migrations only add, and the previous version then runs on the new schema. Check the migrations between the two releases for a `DROP` or a rename first: no rollback undoes those (platform.md, "Deploys and rollback"). Run it from a checkout of the previous tag (`git checkout <previous>`): the manifests come from the checkout. `deploy/platform.sh` refuses a release older than the meter from a newer checkout.
- Site: point DNS back to the legacy landing page.
- Labs: the kill switch on `/admin` stops new labs; running ones end at their limit.

## 5. First week

- Daily: `/admin` overview (labs, failures, VM hours), `/admin/support`, Stripe events, Hetzner spend.
- Metrics: `deploy/platform.sh metrics prod` for environment failures, provider errors and time to ready (platform.md, "Metrics").
- The orphan sweep runs every 5 minutes on its own. After an incident, read "Servers and rows" on `/admin/system`.
- Feedback and support mail turn into issues the same day.
