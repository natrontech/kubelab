# Changelog

What changed in KubeLab, newest first.

## 26.12.16 (2026-12-25)

### Plans

- A Week Pass: one payment opens every course and its certificates for 7 days, with 15 lab hours of its own. It does not renew. A second pass starts when the first one ends.
- New accounts on Free get the first module of every course, two in Kubernetes basics. Accounts created before keep the courses they had on Free.
- Pro checkout starts on the monthly price. Yearly is one click away.

## 26.12.14 (2026-12-18)

### Accounts and plans

- An invite earns lab hours only between two people: an account that signed in on the same browser as the inviter gets no invite hours. The privacy policy names the new cookie for this.
- An invite link counts for one new account, not for every account later created in the same browser.

## 26.12.13 (2026-12-17)

### Learning

- The app opens again for learners whose browser reports an older time zone name, such as `Asia/Calcutta` (India) or `America/Buenos_Aires`. Every page of the app failed with an error for them.

## 26.12.12 (2026-12-16)

### Learning

- "Check the kubectl version" accepts what `kubectl version --client` prints, so you no longer need `awk` for your first Kubernetes exercise.
- "Edit files with nano or vim" shows how to open the file, the keys to save and quit in both editors, and how to get out of vim.
- "Search text with grep" accepts the line count from `wc -l`.
- "Set resource limits on a Pod" explains a Pending pod, and that a running pod needs to be created again to get new limits.

## 26.12.10 (2026-12-12)

### Running it

- The support inbox keeps only mail sent to a kubelab.ch address.
- Building a lab snapshot waits for its test firewall to come free, so the build no longer fails while cleaning up.

## 26.12.9 (2026-12-09)

### Learning

- Every chapter opens with concept cards: the idea behind the exercises in a few short cards with a diagram each, read with the lab off. The Concepts link in a task opens them again in a new tab.
- The dashboard asks what you are working toward: the CKAD, the CKA, the CKS, or Linux and containers first. Your answer turns the courses into a plan that ends with the track's practice exam, and the Continue card says which step of it you are on. "Change goal" switches it any time.
- With an exam goal, the plan shows the exam's topics you practiced, by domain and heaviest first. Each domain links to an exercise on a topic you have not practiced yet.
- "Why it worked": once all checks pass, the task explains the solution.

### Labs

- Every page of the app shows what your lab is doing and what it costs: booting, running with the time left, saving, stopped. Stop works from there too.
- Home follows your lab live: how much lab time it has used, when it stops on its own, and whether your work is saved after a stop.
- Leaving an exercise with unsaved files in the editor asks first.
- In Firefox, the bubbles in the flask that shows while a lab boots are back, and pop at the liquid's surface.

### Accounts and plans

- Change your email address under Settings, Account. A code to the new address confirms it, and the old address gets a notice.
- The privacy policy covers the abuse check of terminal lines and saved files, and says how long we keep server logs and mail sorted out as spam.

## 26.12.8 (2026-12-09)

### Labs

- A folder path in a task opens that folder in the file tree instead of an error tab.
- A path outside your home folder that is not a file is copied when you click it, instead of opening an empty tab.

## 26.12.7 (2026-12-08)

### Learning

- The dashboard says what to do next and why.
- Opening another exercise no longer deletes unsolved work. The lab asks first: go back to that exercise, or set up the new one.
- The CKAD, CKA and CKS pages have a "Buy Exam Pass" button, and "Start free" on them opens a free first exercise.
- Public pages of paid courses say which exercise is free and lead there. On a phone, "Start free" sits above the exercise list.
- Plan cards, the pricing table and the FAQ name the CKA practice exam.

### Labs

- A lab that fails to start points to Help. "Start fresh" shows only when you have a saved lab.
- "Stop lab" in a practice exam asks first and says that the exam clock keeps running.
- On a phone or tablet, the Terminal tab shows the lab state: booting, stopped, failed, not set up or connection lost.
- A lab that hangs while saving is ended after a few minutes, so other labs save without waiting behind it.

### Accounts and plans

- A locked course or exam, and the lab when your free hours run out, name the plan that opens them and lead to its review page. An exam short of lab time offers "Add 20 hours".
- The review page says why its pay button is disabled: "Tick the box above to continue."
- Sign-in: the switch to an email link is called "Use a link instead". After sign-up, the page asks for the 6-digit code.
- Settings, Security: with an older sign-in, "Sign in again to add a passkey" brings you back to the page.
- Deleting your account removes your saved lab right away.

### Support

- You can add a screenshot to a Help message. Only you and our support team can open it.
- The privacy policy covers screenshots in Help: location and other metadata are removed before sending.

## 26.12.6 (2026-12-08)

### Labs

- Browser notifications, if you turn them on: your lab is ready, the session or the idle stop is near, the lab stopped, or a practice exam has 10, 5 or 1 minutes left. They show only while the KubeLab tab is in the background. Turn them on from the boot screen or in Settings > Notifications.
- A lab that keeps failing to start waits after 20 minutes of start time in an hour, or 60 in a day. If your saved lab is the reason, "Start fresh" still starts one.

### Support

- A Help button on every app page, also in the lab and in exams. Pick bug, question, idea or billing, write without leaving your exercise, and read our answer in the same panel. If you don't open the answer within 10 minutes, it comes by mail. The panel lists what it attaches before you send.
- The privacy policy says what a Help message stores and for how long.

## 26.12.5 (2026-12-08)

### Labs

- If you shut down your lab VM, the lab ends within a minute and says so. While the VM does not answer, the lab says so, and after a reboot it comes back on its own.
- A saved lab that takes too long to restore stops with "did not start in time" instead of keeping you waiting for 20 minutes. Your earlier save stays.
- You can start up to 20 labs an hour.

## 26.12.4 (2026-12-08)

### Learning

- On a 320 px phone, long course titles wrap, and course and exam pages fit the screen.

### Accounts and plans

- Lab time an hour pack paid for no longer counts against your plan hours as well.
- A refunded hour pack or Exam Pass stops a running lab, as a withdrawal does.

## 26.12.3 (2026-12-08)

### Learning

- A timed practice exam for the CKA: 8 random tasks from the CKA track in one lab, 100 minutes, no hints. The CKA page shows it.
- Four new exercises: keep pods running with a ReplicaSet, repair a Service its client cannot reach, provision volumes with a CSI driver, and back up and restore etcd.
- 133 exercises in six courses: Linux basics, Containers, Kubernetes basics, Kubernetes advanced, Cluster administration and Kubernetes security.
- Cluster administration comes before Kubernetes security, and in Kubernetes advanced scheduling comes before troubleshooting.
- Stricter checks: they no longer pass right after setup or accept a shortcut. CronJob checks run the job, and network policy and RBAC checks fail on an open cluster.
- In an exam, a check that only proves you broke nothing counts once you start its task.

### Progress

- "What's new" in the header lists new courses, exams and features. The dashboard shows the newest one as a card until you close it.
- The dashboard explains each progress number and what to do next.
- A solved exercise shows your run: how long it took, and how many checks, hints and resets you used.

### Labs

- One control shows the lab's time, your plan hours and Stop.
- The breadcrumb menu shows the whole course by module.
- Links to the docs open in a new tab, and values you can copy show a copy icon.
- The loader's bubbles form, grow and pop at the surface.
- Every lab has gVisor release-20261123.2 and kube-bench 0.17.0.
- The passkey and running-lab banners stay readable on a phone.

### Accounts

- A failed GitHub connect says which email GitHub sends.

## 26.12.2 (2026-12-07)

### Learning

- A new course for the CKA, Cluster administration: issue a client certificate for a new user, write a kubeconfig, inspect containers with crictl, find the CNI plugin and the pod network, run a static pod, and back up the cluster datastore.
- Three scheduling exercises in Kubernetes advanced: a PodDisruptionBudget, a PriorityClass, and replicas that anti-affinity keeps Pending.
- 129 exercises in six courses: Linux basics, Containers, Kubernetes basics, Kubernetes advanced, Kubernetes security and Cluster administration.

### Labs

- The lab view explains how saving works, how lab hours count, and which VM size you get.
- Values in a task, such as names and paths, copy with one click.

### Accounts and plans

- The checkout page is an order summary: what you get, and the total.
- The cancel form shows a field only when your choice needs it. On Billing, "Cancel contracts here" is a button.
- Sign-in no longer says it sent a code to an address without an account. It says when no mail comes and points to sign-up.
- Team shows in the menu only for team admins.

## 26.12.1 (2026-12-07)

The first release of KubeLab 2.0, rebuilt from scratch.

### Labs

- Every learner gets their own VM with k3s, kubectl, Helm, Podman, jq, yq, vim and nano. You are root.
- Podman also answers to `docker`. Build an image and run it in your cluster on the same VM. The demo web app `kubelab-demo` is on every VM and published as an image.
- Your shell survives a page reload and a dropped connection.
- An editor next to the terminal: a file tree, tabs, and file paths in the task that open the file.
- Stopping a lab saves your cluster and your home directory. The next start restores them. **Start fresh** deletes the saved lab when it is broken.
- Each lab VM is rebuilt from a clean image before the next learner uses it.
- Outgoing traffic from a lab goes through an allowlist and a bandwidth cap.

### Learning

- 120 exercises in five courses: Linux basics, Containers, Kubernetes basics, Kubernetes advanced and Kubernetes security. CI runs every exercise's setup, checks and solution.
- Every exercise links the documentation page it needs, as in the real exam.
- Named checks that show the cluster's own output when they fail.
- Hints one at a time, and a solution that explains why it works.
- XP, levels, daily streaks, badges and completion certificates with a public page.
- Timed practice exams for the CKAD and CKS: ten random tasks in one lab, 60 or 90 minutes, no hints, the Kubernetes docs allowed, a score at the end.
- Pro and Team pick a bigger lab: up to 4 vCPU and 8 GB.
- A welcome mail, a reminder before a streak ends and one before a workshop starts. Turn each off in Settings or with one click in the mail.

### Accounts and plans

- Sign in with a password, an emailed link or code, a passkey, or GitHub. Two-factor sign-in.
- Free, Pro, Exam Pass and Team plans, paid through Stripe.
- Need more hours? Add 20 lab hours with one payment, on every plan and once a month on Free. A pack stays valid for 365 days and counts after the plan's hours.
- Download all your data, or delete your account, in Settings.

### Workshops

- Trainers run a course for a group. Participants join with a code.
- A live progress board, a help queue and broadcast messages for the trainer.
- Participants get a mail when the trainer cancels a workshop before it starts.

### Website

- Landing page, pricing, a public course catalog, pages for the CKA, CKAD and CKS, and legal pages.
- The landing, pricing, workshop, course, sign-in and legal pages also in German.
- Help pages, this changelog, a sitemap and link previews.
- A new design: the blue field, the flask logo and form controls that look the same in every browser.

### Running it

- Kustomize manifests, a kind setup for local tests and a single platform node for production.
- Weekly checks find outdated pins, vulnerable dependencies and retired server types. An agent answers each finding with a pull request or an issue.
