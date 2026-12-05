# Copy: before and after

Rules are in the voice section of `docs/design/system.md`. Rows marked **done** are live on `design/system`. The launch price note is open: it is a business decision.

## Landing page

| Where          | Before                                                                                                                                                      | After                                                                                                                              | Status |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Hero eyebrow   | none                                                                                                                                                        | 66 exercises · CKAD and CKA tracks (said CKS, but no CKS course exists)                                                            | done   |
| Hero title     | Learn Kubernetes on a cluster of your own.                                                                                                                  | Learn Kubernetes on a cluster that is yours.                                                                                       | done   |
| Hero lead      | A real VM with root, a browser terminal and checks that tell you what went wrong. 10 free lab hours a month.                                                | Every exercise boots a real VM with root and a browser terminal. Checks tell you what is still broken, not just that something is. | done   |
| Hero note      | No credit card. Made in Switzerland, labs in Germany.                                                                                                       | 10 lab hours a month free · no credit card                                                                                         | done   |
| Steps title    | Three steps to your first passing check                                                                                                                     | (removed with the 01/02/03 steps; the hero player shows the flow)                                                                  | done   |
| Steps lead     | No install. Your lab runs in the browser.                                                                                                                   | (removed with the 01/02/03 steps; the hero player shows the flow)                                                                  | done   |
| Checks title   | Checks that say what is wrong                                                                                                                               | Checks that point at the broken part                                                                                               | done   |
| Checks lead    | Every exercise has named checks. A failing check tells you which part is missing, so you fix the task instead of guessing.                                  | Each exercise has named checks. A failing one shows the cluster's own output, so you fix the task instead of guessing.             | done   |
| Hints title    | Stuck? Take one hint at a time.                                                                                                                             | Hints, one at a time                                                                                                               | done   |
| Hints lead     | Hints go from a nudge to the exact command. The solution explains why it works.                                                                             | The first hint nudges. The last one is the command. The solution explains why it works.                                            | done   |
| Cluster title  | A real cluster, not a simulator                                                                                                                             | k3s on your own VM                                                                                                                 | done   |
| Progress title | See your progress. Earn a certificate.                                                                                                                      | XP, streaks and a certificate you can link to                                                                                      | done   |
| Teams title    | Train your team on real clusters                                                                                                                            | Workshops on real clusters                                                                                                         | done   |
| Teams lead     | Natron trainers run workshops, remote or on site. Participants join with a code and the trainer sees every lab live.                                        | A trainer runs the session, remote or on site. Everyone joins with a code. The trainer sees every terminal live.                   | done   |
| Pricing title  | Start free. Pay when you need more lab time.                                                                                                                | Free to start. Pay for more lab hours.                                                                                             | done   |
| Final title    | Open a terminal in your own cluster                                                                                                                         | Your cluster is 20 seconds away                                                                                                    | done   |
| Facts strip    | 66 exercises / 1 VM / k3s / Open source                                                                                                                     | (removed; each fact repeated the hero or a section below)                                                                          | done   |
| Cluster lead   | Each learner gets a VM with k3s, kubectl, Helm, jq and yq. You are root. When you stop, we save your cluster and home directory and restore them next time. | Each learner gets a VM with k3s, kubectl, Helm, jq and yq. (The cards below say root and saved on stop.)                           | done   |
| Workshops card | Half day, one day or two days. Join with a code. A live progress board and a help queue for the trainer.                                                    | Half day, one day or two days. A live progress board and a help queue for the trainer.                                             | done   |
| Where lead     | Natron Tech AG in Bern builds and runs KubeLab. Each lab is a VM at Hetzner in Germany.                                                                     | (removed; the three facts below say it)                                                                                            | done   |
| Pro badge      | For regular practice                                                                                                                                        | (removed; the tagline says it, the blue border marks the plan)                                                                     | done   |

## Dashboard

| Where            | Before                                                                                                                                       | After                                                                                                                                  | Status |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Subtitle         | Pick up where you left off.                                                                                                                  | (removed; the card below says it)                                                                                                      | done   |
| Continue eyebrow | UP NEXT / CONTINUE / START HERE                                                                                                              | `$ kubelab next` / `continue` / `start` with a blinking cursor                                                                         | done   |
| Continue button  | Open exercise                                                                                                                                | Start exercise (new) / Continue (started)                                                                                              | done   |
| First lab text   | We start a real Kubernetes cluster for you. It takes about 20 seconds. Then you type commands and the checks tell you when you got it right. | You get a VM with Kubernetes. It boots in about 20 seconds. Type commands, press Check, and the checks tell you what is still missing. | done   |
| Level            | 410 / 450 XP                                                                                                                                 | 410 / 450 XP, plus "40 XP to level 4"                                                                                                  | done   |
| Lab time         | 59 h 43 min left                                                                                                                             | 59 h 43 min left (mono, same format everywhere)                                                                                        | done   |
| Streak           | 5 d                                                                                                                                          | 5 days                                                                                                                                 | done   |
| Course counter   | 10 of 58 exercises                                                                                                                           | 10/58 done                                                                                                                             | done   |
| Course tag       | CKAD PREP                                                                                                                                    | CKAD track                                                                                                                             | done   |

## Exercise player

| Where                | Before                                                                     | After                                                                                     | Status |
| -------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------ |
| Status pill, booting | Starting lab, 3 s                                                          | Booting · 3 s                                                                             | done   |
| Status pill, ready   | Running · 237 min                                                          | Running · 237 min left                                                                    | done   |
| Terminal tab         | Terminal                                                                   | ~ bash                                                                                    | done   |
| Section labels       | Checks / Hints / Solution (bold)                                           | CHECKS / HINTS / SOLUTION (mono eyebrow)                                                  | done   |
| Top bar hours        | 59.7 h left                                                                | 59 h 40 min left (match the dashboard format)                                             | done   |
| Pass banner          | Exercise complete                                                          | All checks pass. +20 XP                                                                   | done   |
| Boot title           | Starting your lab 3 s                                                      | Booting your lab · 3 s                                                                    | done   |
| Queue note           | All lab machines are busy. Keep this page open; your lab starts by itself. | Every lab VM is busy. You are number 2. Keep this tab open and the lab starts on its own. | done   |
| Reconnect            | Connection lost. Reconnecting.                                             | Terminal disconnected. Reconnecting. Your lab keeps running.                              | done   |
| Keyboard tip         | Ctrl Shift M: Tab moves focus                                              | Ctrl Shift M lets Tab leave the terminal                                                  | done   |

## Pricing

| Where          | Before                                                           | After                                                                             | Status |
| -------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------ |
| Title          | Start free. Pay when you need more lab time.                     | Pay for lab hours, not for content                                                | done   |
| Checkout error | Checkout did not open. Try again or write to support@kubelab.ch. | Checkout did not open. Try again. If it fails twice, write to support@kubelab.ch. | done   |
| Row label      | Stops after idle                                                 | Idle stop after                                                                   | done   |
| Row label      | Checks, hints and solutions                                      | Checks, hints, solutions                                                          | done   |
| Price note     | Price at launch                                                  | Launch price, kept while you stay subscribed                                      |        |

## Auth

| Where             | Before                                            | After                                       | Status |
| ----------------- | ------------------------------------------------- | ------------------------------------------- | ------ |
| Login title       | Welcome back                                      | Sign in                                     | done   |
| Login subtitle    | Sign in to continue where you left off.           | Your lab is where you left it.              | done   |
| Login error       | Email or password is wrong.                       | That email and password do not match.       | done   |
| Rate limit        | Too many attempts. Wait 10 seconds and try again. | Too many attempts. Try again in 10 seconds. | done   |
| Magic link toggle | Sign in with an email link instead                | Email me a sign-in link                     | done   |
| Signup title      | Start learning for free                           | Create your account                         | done   |
| Signup subtitle   | 10 lab hours every month. No credit card.         | 10 lab hours a month free. No credit card.  | done   |
| Signup button     | Create free account                               | Create account                              | done   |
| Password hint     | At least 10 characters.                           | 10 characters or more.                      | done   |
