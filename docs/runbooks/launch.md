# Launch

The switch from the legacy site to KubeLab 2.0. Work top to bottom. Each step names its proof. The owner does the steps marked **owner**.

## 1. Before the day

| Check | Proof |
|---|---|
| CI is green on `v2` | the latest run on GitHub Actions |
| Every exercise passes in a real environment | the nightly content run, or `make content-test` |
| The golden paths pass | `make e2e` (sign-up, email, lab, check, XP, workshop, sign-in methods, network loss, exams, admin, mail) |
| The learner snapshot has the current agent | `hcloud image list -t snapshot -l kubelab/image=env` shows a build from the release commit |
| A real VM runs an exercise | `make platform-test` on the dev node, then `make platform-down` |
| Load holds | `make load-test` (see platform.md, "Load test") |
| Backups restore | the restore in platform.md, "Restore Postgres", done once on the production node, with the row count compared |
| Security review | a `security-reviewer` run on the release diff with no open high finding |
| Legal texts final | no draft banner on `/legal/*`: address, UID, refunds, retention filled in (**owner**) |
| Prices final | `pricing.json` in the private ops repo matches Stripe (**owner**) |

## 2. Accounts and keys (owner)

- Stripe live mode: secret key, webhook secret, the four price lookup keys, customer portal with quantity changes, promotion codes as wanted.
- Resend: domain verified, SMTP credentials, an inbound route for the support address, the webhook secret (`RESEND_WEBHOOK_SECRET`) and an API key that reads received mail (`RESEND_API_KEY`).
- Hetzner: the two production projects and their hcloud contexts (platform.md, "Production bootstrap").
- GitHub and Google OAuth apps with the production callback URLs.
- The age key for the platform Secrets.
- A Docker Hub account for the registry mirror.
- Plausible: the site, the goals `Start free`, `Choose plan` and `Sign up`, and the custom properties `position` and `plan`.

## 3. The day

1. `make release`. It tags the next CalVer version (`26.12.1`, then `26.12.2`; a new month starts at `.1`). Wait for the release workflow: images in GHCR, release notes on GitHub.
2. Prepend the release notes to `CHANGELOG.md` and rename "Unreleased".
3. `make snapshot VERSION=26.12.1` in the labs project. Note the snapshot id.
4. `make platform-up ENV=prod` once, then `make deploy ENV=prod VERSION=26.12.1 HCLOUD_IMAGE=<id> CONFIRM=prod`. All smoke checks pass.
5. Sign up with a real address, confirm it, finish the first exercise, buy Pro with a real card, refund it in Stripe (**owner**).
6. Every admin signs in with an email code and turns on two-factor at once (ADR 0011). Then `SELECT email FROM "user" WHERE role = 'admin' AND NOT coalesce(two_factor_enabled, false)` returns no rows.
7. DNS for the apex and `www` to the platform node (**owner**). Keep the old record's TTL low the day before.
8. Switch `main` to v2 (**owner**).

## 4. Rollback

- App: `make deploy ENV=prod VERSION=<previous> HCLOUD_IMAGE=<previous id> CONFIRM=prod`. Migrations only add, so the previous version runs on the new schema.
- Site: point DNS back to the legacy landing page.
- Labs: the kill switch on `/admin` stops new labs; running ones end at their limit.

## 5. First week

- Daily: `/admin` overview (labs, failures, VM hours), `/admin/support`, Stripe events, Hetzner spend.
- Metrics: `deploy/platform.sh metrics prod` for environment failures, provider errors and time to ready (platform.md, "Metrics").
- The orphan sweep runs every 5 minutes; `make sweep` by hand after any incident.
- Feedback and support mail turn into issues the same day.
