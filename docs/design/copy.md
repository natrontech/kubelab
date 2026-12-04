# Copy: before and after

Rules are in the voice section of `docs/design/system.md`. Rows marked **done** are in the reference screens on `design/system`. The rest is for the rollout.

## Landing page

| Where          | Before                                                                                                                     | After                                                                                                                              | Status |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Hero eyebrow   | none                                                                                                                       | 66 exercises · CKAD and CKS tracks                                                                                                 | done   |
| Hero title     | Learn Kubernetes on a cluster of your own.                                                                                 | Learn Kubernetes on a cluster that is yours.                                                                                       | done   |
| Hero lead      | A real VM with root, a browser terminal and checks that tell you what went wrong. 10 free lab hours a month.               | Every exercise boots a real VM with root and a browser terminal. Checks tell you what is still broken, not just that something is. | done   |
| Hero note      | No credit card. Made in Switzerland, labs in Germany.                                                                      | 10 lab hours a month free · no credit card                                                                                         | done   |
| Steps title    | Three steps to your first passing check                                                                                    | From zero to a passing check in five minutes                                                                                       |        |
| Steps lead     | No install. Your lab runs in the browser.                                                                                  | Nothing to install. Open a tab, get a shell.                                                                                       |        |
| Checks title   | Checks that say what is wrong                                                                                              | Checks that point at the broken part                                                                                               |        |
| Checks lead    | Every exercise has named checks. A failing check tells you which part is missing, so you fix the task instead of guessing. | Each exercise has named checks. A failing one shows the cluster's own output, so you fix the task instead of guessing.             |        |
| Hints title    | Stuck? Take one hint at a time.                                                                                            | Hints, one at a time                                                                                                               |        |
| Hints lead     | Hints go from a nudge to the exact command. The solution explains why it works.                                            | The first hint nudges. The last one is the command. The solution explains why it works.                                            |        |
| Cluster title  | A real cluster, not a simulator                                                                                            | k3s on your own VM                                                                                                                 |        |
| Progress title | See your progress. Earn a certificate.                                                                                     | XP, streaks and a certificate you can link to                                                                                      |        |
| Teams title    | Train your team on real clusters                                                                                           | Workshops on real clusters                                                                                                         |        |
| Teams lead     | Natron trainers run workshops, remote or on site. Participants join with a code and the trainer sees every lab live.       | A trainer runs the session, remote or on site. Everyone joins with a code. The trainer sees every terminal live.                   |        |
| Pricing title  | Start free. Pay when you need more lab time.                                                                               | Free to start. Pay for more lab hours.                                                                                             |        |
| Final title    | Open a terminal in your own cluster                                                                                        | Your cluster is 20 seconds away                                                                                                    |        |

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
| Top bar hours        | 59.7 h left                                                                | 59 h 40 min left (match the dashboard format)                                             |        |
| Pass banner          | Exercise complete                                                          | All checks pass. +20 XP                                                                   |        |
| Boot title           | Starting your lab 3 s                                                      | Booting your lab · 3 s                                                                    |        |
| Queue note           | All lab machines are busy. Keep this page open; your lab starts by itself. | Every lab VM is busy. You are number 2. Keep this tab open and the lab starts on its own. |        |
| Reconnect            | Connection lost. Reconnecting.                                             | Terminal disconnected. Reconnecting. Your lab keeps running.                              |        |
| Keyboard tip         | Ctrl Shift M: Tab moves focus                                              | Ctrl Shift M lets Tab leave the terminal                                                  |        |

## Pricing

| Where          | Before                                                           | After                                                                             | Status |
| -------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------ |
| Title          | Start free. Pay when you need more lab time.                     | Pay for lab hours, not for content                                                |        |
| Checkout error | Checkout did not open. Try again or write to support@kubelab.ch. | Checkout did not open. Try again. If it fails twice, write to support@kubelab.ch. |        |
| Row label      | Stops after idle                                                 | Idle stop after                                                                   |        |
| Row label      | Checks, hints and solutions                                      | Checks, hints, solutions                                                          |        |
| Price note     | Price at launch                                                  | Launch price, kept while you stay subscribed                                      |        |

## Auth

| Where             | Before                                            | After                                       | Status |
| ----------------- | ------------------------------------------------- | ------------------------------------------- | ------ |
| Login title       | Welcome back                                      | Sign in                                     |        |
| Login subtitle    | Sign in to continue where you left off.           | Your lab is where you left it.              |        |
| Login error       | Email or password is wrong.                       | That email and password do not match.       |        |
| Rate limit        | Too many attempts. Wait 10 seconds and try again. | Too many attempts. Try again in 10 seconds. |        |
| Magic link toggle | Sign in with an email link instead                | Email me a sign-in link                     |        |
| Signup title      | Start learning for free                           | Create your account                         |        |
| Signup subtitle   | 10 lab hours every month. No credit card.         | 10 lab hours a month free. No credit card.  |        |
| Signup button     | Create free account                               | Create account                              |        |
| Password hint     | At least 10 characters.                           | 10 characters or more.                      |        |
