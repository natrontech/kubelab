# Changelog

What changed in KubeLab, newest first.

## Unreleased

### Learning

- A timed practice exam for the CKA: 8 random tasks from the CKA track in one lab, 100 minutes, no hints. The CKA page shows it.
- 132 exercises in six courses: Linux basics, Containers, Kubernetes basics, Kubernetes advanced, Cluster administration and Kubernetes security.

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
