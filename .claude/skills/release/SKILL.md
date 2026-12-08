---
name: release
description: "Cut a release: tag, images, snapshot, changelog, What's new highlights and the newsletter decision. Production deploys only on the owner's yes."
disable-model-invocation: true
argument-hint: "[version yy.m.n, for example 26.12.3; empty takes the next one]"
---

# Release $ARGUMENTS

Versions are CalVer `yy.m.n`: `26.12.3` is the third release in December 2026. Each step that touches production waits for an explicit "go" from the owner in chat. The private ops repo has the account details these steps need; none of them go into this repo.

## 1. CI is green on the commit

On `main`, a clean tree, pulled. The newest run for `HEAD` passed:

```bash
gh run list -b main -L 3
```

A red run or one still going: stop and say which.

## 2. Notes and highlights, before the tag

Both ship with the tag, so they go in first, in one PR into `main`.

1. `scripts/release-notes.sh <version>` groups the commits since the last tag. Rewrite them for learners in plain English under `## <version> (<date>)` in `CHANGELOG.md`, replacing `## Unreleased` if it is there. Fixes stay one line each. Admin-only changes do not go in.
2. For each change, ask: **is it relevant to learners?** A new course, exercise, exam or a feature they see or use is. A fix, a refactor, an admin page or a CI change is not.
3. Each relevant change gets an entry in `HIGHLIGHTS.yaml` (the comment at its top lists the fields). Set `date` to the release date, also on entries an earlier PR added for this release. One or two sentences, what the learner can now do, and an `href` to the page where they try it. `make check-fast` fails on a link to a course, exam or help page that does not exist.
4. The app shows a dot on "What's new" in the header for highlights newer than the learner last opened, and the newest one as a card on the dashboard. A release with no highlight shows nothing new, which is fine.

Merge the PR, then go on from the merge commit.

## 3. Tag

```bash
git checkout main && git pull
make release VERSION=<version>
```

Without `VERSION` it takes the next index of the month. The tag starts the Release workflow: it builds the `web`, `lab`, `env` and `demo` images, pushes them to GHCR and writes the GitHub release from the commits. Wait until it is green: `gh run list -w Release -L 1`.

## 4. Learner snapshot

From the tag, with the `HCLOUD_TOKEN` of the labs project in the environment (the hcloud context `kubelab-labs`, see `docs/runbooks/platform.md`):

```bash
git checkout <version>
make snapshot VERSION=<version>
```

Packer runs one build server in the labs project and prints the snapshot id. Note it. The target then boots one throwaway server from that snapshot and deletes it again (`images/env/boot-check.sh`). The server powers off only if `lab` runs, the agent unit starts and k3s has a Ready node. `snapshot <id> does not boot` ends the release here: fix the image and build again. The red snapshot stays, relabelled `kubelab/version=does-not-boot` and `kubelab/image=env-does-not-boot`, so the deploy refuses its id and the rebuild is the newest for the version. If the red was wrong, `hcloud image add-label --overwrite <id> kubelab/version=<version> kubelab/image=env` puts the labels back, then run `images/env/boot-check.sh <id>` again. The version is still in the snapshot's description, `kubelab-env-<version>`. `snapshot <id> is not proven to boot` means the check itself could not run (quota, capacity, token): fix that and run `images/env/boot-check.sh <id>` again. Give the command 10 minutes: a red check waits 5 of them.

`make snapshot` refuses a release version when HEAD is not that tag. Build one for every release, also when `images/env` did not change: the snapshot carries that release's agent, and the deploy refuses a snapshot built for another version.

## 5. Deploy, only with the owner's yes

Ask: "Deploy <version> with snapshot <id> to production?" and wait for a plain yes. Then:

```bash
CONFIRM=prod VERSION=<version> HCLOUD_IMAGE=<snapshot id> make deploy ENV=prod
```

Run it from the checkout of the tag: the deploy refuses any other tree. It applies, waits and runs the smoke checks, a second time if one fails. If one fails again it puts back the apps it changed and `kubelab-config`. Migrations, policies, routes and the egress pod stay as applied: name them in the report (platform.md, "Deploys and rollback"). A `WARN` on archives or backups does not roll back: report it the same day. Report the smoke result line by line.

Then point the daily maintenance run at the new snapshot. It checks that the live snapshot still exists:

```bash
gh variable set HCLOUD_IMAGE --body <snapshot id>
```

Then prove the snapshot in a lab. The boot check in step 4 had no gateway: it proved that the image boots, not that a lab VM connects, pulls through the mirror and runs an exercise. Warm VMs from the old snapshot keep running after the deploy, and a test on one proves nothing: on 2026-12-08 a test passed on an old VM while every new VM failed to boot. Wait until a VM on the new snapshot is warm, then run the lab test:

```bash
hcloud --context kubelab-labs server list -l kubelab/managed-by=kubelab-prod -o json | jq -r '.[] | [.name, .image.id, .status] | @tsv'
CONFIRM=prod make platform-test ENV=prod
```

The test claims a warm VM. Run it only when every lab VM in the list shows the new snapshot id. Waiting alone may never get there: the pool keeps an idle warm VM for another paid hour as long as it needs one, so an old VM stays until someone claims it. Claim it with the test instead. The claim takes the old VM first (it is ready and its paid hour ends first), and the VM is rebuilt from the new snapshot or deleted when the test ends. Repeat while the list still shows the old id, then run the test once more: that last run is the proof.

After the exercise, the test saves a lab of a test user, restores it in a second lab and removes it again. The run must end with both lines: `test: passed in a real learner VM` and `test: a lab saved and restored in a real learner VM`. Report the phase times it prints.

## 6. Changelog and newsletter

1. `/changelog` shows the highlights on top and the notes below. Open it and check the new section.
2. Decide whether the release is worth a newsletter issue. Only for a new course, a new exam or a big feature, and at most about once a month. Fixes and small features never are; they live in "What's new".
3. If it is: draft the issue for the owner. Plain text, a subject and a few short paragraphs, each with the link to try it. Give it to the owner in chat. The owner pastes it into `/admin/newsletter`, sends a test to themself, ticks the box and sends.
4. **Never send the newsletter yourself**, and never press "Send a test" or "Send" in `/admin/newsletter`. Mail to learners is the owner's decision, issue by issue.
