<h1 align="center">
  <a href="https://kubelab.ch"><img height="90" src="assets/kubelab-logo.svg" alt="KubeLab" /></a>
</h1>

<p align="center">Learn Linux, containers and Kubernetes on a machine of your own, in your browser.</p>

<p align="center">
  <a href="https://kubelab.ch">Website</a> ·
  <a href="https://kubelab.ch/courses">Courses</a> ·
  <a href="https://kubelab.ch/changelog">Changelog</a> ·
  <a href="docs/decisions">Decisions</a>
</p>

<p align="center">
  <a href="https://github.com/natrontech/kubelab/actions/workflows/ci.yml"><img src="https://github.com/natrontech/kubelab/actions/workflows/ci.yml/badge.svg?branch=v2" alt="CI" /></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/github/license/natrontech/kubelab" alt="License" /></a>
</p>

<p align="center"><img src="assets/readme-player.png" width="760" alt="An exercise next to its terminal: both checks pass and the learner earns 20 XP." /></p>

Every exercise boots a VM for you with k3s, kubectl, Helm, Podman, jq and yq. The task sits next to a terminal in the browser. Press Check, and checks run inside the machine and say what is still wrong: "Service web has no endpoints. Its selector app=frontend matches no pod."

## What you get

- **A VM per learner.** A real cluster of your own, shared with nobody. Stopping a lab saves the cluster and your home directory.
- **Checks that explain.** Each exercise has named checks. A failing one shows what the cluster returned.
- **Hints, one at a time.** The last hint is the command. The solution explains why it works.
- **Courses** from shell basics and containers to cluster troubleshooting. Kubernetes courses follow the CKAD, CKA and CKS curricula. Exercises draw their own names and values for each learner.
- **Practice exams** for the CKAD and CKS. Ten random tasks, 60 or 90 minutes, no hints.
- **XP, streaks and certificates** with a public page you can link to.
- **Workshops.** A trainer runs a group with a join code, sees who is stuck and answers help requests live.

Try it on [kubelab.ch](https://kubelab.ch) with 2 free lab hours. No credit card.

## How it works

```mermaid
flowchart LR
  B[Browser] -- HTTPS --> W[Web app<br/>SvelteKit]
  B -- terminal over WebSocket --> G[Gateway]
  W --> P[(Postgres)]
  O[Orchestrator] --> P
  O -- creates and recycles --> V[Learner VM<br/>k3s + agent]
  V -- agent dials out --> G
```

The web app holds accounts, courses, progress and billing. The orchestrator keeps a warm pool of VMs and hands one to each learner. The agent in the VM dials out to the gateway, so learner VMs accept no inbound connections. Checks are sent at check time and never stored in the VM. Details: [ADR 0001](docs/decisions/0001-lab-plane.md) (lab plane) and [ADR 0004](docs/decisions/0004-lab-security.md) (lab security).

| Path             | What                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`       | SvelteKit app: marketing pages, learner app, instructor console, admin, auth, billing and email. Owns the Postgres schema.   |
| `services/lab`   | One Go binary with three roles: `orchestrator` starts and recycles VMs, `gateway` carries terminals, `agent` runs in the VM. |
| `images/env`     | The learner machine: Debian, k3s, tools and the agent. Builds a container image locally and a cloud VM snapshot with Packer. |
| `content`        | Courses and exercises: Markdown plus a `task.yaml` per exercise. CI runs every exercise in a real environment.               |
| `deploy`         | Kustomize base, the kind overlay and the platform scripts.                                                                   |
| `docs/decisions` | Architecture decisions.                                                                                                      |

## Run it locally

You need Docker, Go 1.26, Node 26 and pnpm.

```bash
make install
make demo
```

`make demo` starts Postgres, Mailpit, stripe-mock and S3 in Docker, builds the learner image on first run, seeds demo accounts (see `apps/web/scripts/seed.ts`) and serves the app on http://localhost:5173. Mail lands in Mailpit at http://localhost:58025. Labs run as local containers.

Other targets: `make help`.

## Tests

```bash
make check
```

```bash
make e2e
```

```bash
make content-test EX=kubernetes-basics/first-steps/run-pod
```

`make check` runs Go vet and tests, svelte-check, unit tests, the content linter and Prettier. `make e2e` runs the Playwright golden paths. `make kind-test` deploys the whole stack to a throwaway kind cluster and runs one exercise through it.

## Write an exercise

Each exercise is a folder under `content/<course>/<module>/<exercise>` with `task.yaml`, `README.md` and `solution.md` (task format v3, [ADR 0005](docs/decisions/0005-content-framework.md)). `task.yaml` holds the parameters, setup, checks, hints and solution. Checks are CEL expressions over Kubernetes objects, files, HTTP responses or command output; `lab check` evaluates them in the learner's VM. Folder prefixes like `02-` set the order and are not part of the id.

`make content-lint` validates the format and renders every task for three seeds. `make content-test` proves each task in a real environment: after setup the checks fail, after the solution they pass. The `exercise-authoring` skill in `.claude/skills` has the details.

Found a wrong check or an unclear task? Open an issue with the exercise id from the URL.

## Security

Learners are root in their VM, so the VM is treated as hostile. Nothing secret goes into the image or into cloud-init. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

The code is under the [Functional Source License 1.1](LICENSE.md) (FSL-1.1-ALv2). You may use, change and self-host it for any purpose except a competing product or service. Each release becomes Apache 2.0 two years after it ships. Code up to the tag `apache-final` stays Apache 2.0 ([NOTICE](NOTICE)).

The exercises in `content/` are under [CC BY-NC-SA 4.0](content/LICENSE): share and adapt them for non-commercial use, with credit, under the same license. Paid training needs a license from us: see [content/LICENSING.md](content/LICENSING.md).

Built and run by [Natron Tech AG](https://natron.ch) in Bern, Switzerland.

CKA, CKAD and CKS are trademarks of The Linux Foundation. KubeLab is not affiliated with The Linux Foundation.
