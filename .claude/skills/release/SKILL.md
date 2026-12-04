---
name: release
description: "Cut a release: version, notes, images. Jan starts production rollouts."
disable-model-invocation: true
argument-hint: "[version, for example 2027.1.0]"
---
# Release $ARGUMENTS

1. On `v2` (later `main`), clean tree, CI green for HEAD (`gh run list -b v2 -L 3`).
2. Generate notes: `scripts/release-notes.sh <last-tag>` groups conventional commits into Features, Fixes, Content, Security. Rewrite them for learners in plain English.
3. `git tag <version> && git push origin <version>`. The release workflow builds and pushes the images to GHCR and creates the GitHub release with the notes.
4. Production: bump the image tag in applications-natron on a branch and open an MR. Jan merges.
5. After rollout: smoke test (`scripts/smoke.sh https://kubelab.ch`), add the entry to `apps/web/src/content/changelog/`.
