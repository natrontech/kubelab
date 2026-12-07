<h1 align="center">
  <a href="https://kubelab.ch"><img height="90" src="assets/kubelab-logo.svg" alt="KubeLab" /></a>
</h1>

<p align="center"><b>Hands-on Kubernetes and Linux labs in your browser.</b><br />Every exercise runs on a VM of your own, and the checks tell you what is still wrong.</p>

<p align="center">
  <a href="https://kubelab.ch">Try it</a> ·
  <a href="https://kubelab.ch/courses">Courses</a> ·
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="#write-an-exercise">Write an exercise</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="https://kubelab.ch/changelog">Changelog</a>
</p>

<p align="center">
  <a href="https://github.com/natrontech/kubelab/actions/workflows/ci.yml?query=event%3Aschedule"><img src="https://github.com/natrontech/kubelab/actions/workflows/ci.yml/badge.svg?branch=main&event=schedule" alt="Nightly CI" /></a>
  <a href="https://github.com/natrontech/kubelab/releases/latest"><img src="https://img.shields.io/github/v/release/natrontech/kubelab?sort=date" alt="Latest release" /></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/license-FSL--1.1--ALv2-blue" alt="License: FSL-1.1-ALv2" /></a>
  <a href="https://github.com/natrontech/kubelab/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22"><img src="https://img.shields.io/github/issues/natrontech/kubelab/good%20first%20issue?label=good%20first%20issues" alt="Good first issues" /></a>
</p>

<p align="center"><img src="assets/readme/exercise-check.png" width="900" alt="An exercise next to its terminal. The learner listed the pods with their labels and the empty EndpointSlice, pressed Check, and both checks explain why the Service reaches no pods." /></p>

Open an exercise and KubeLab boots a VM with k3s, kubectl, Helm, Podman, jq and yq. The task sits next to a terminal. Press **Check**, and the checks run inside the machine and say what the cluster returned: "The Service frontend does not select application=demo1, the label the Deployment gives its pods."

## What you get

- **A VM per learner.** A real cluster, shared with nobody. Stopping a lab saves the cluster and your home directory, and the next start restores them.
- **Checks that explain.** Each exercise has named checks. A failing one shows what is wrong, not just a red cross.
- **Values of your own.** Exercises draw names and numbers per learner, so a solution cannot be copied from a neighbor.
- **Hints, one at a time.** The last hint is the command. The solution explains why it works.
- **129 exercises in six courses**, from the shell to cluster hardening. The Kubernetes courses cover the CKAD, CKA and CKS curricula.
- **Practice exams** for the CKA, CKAD and CKS: random tasks in one lab, against the clock, no hints, the Kubernetes docs allowed.
- **XP, streaks, badges and completion certificates** with a public page you can link to.
- **Workshops.** A trainer opens a session with a join code, presents the slides, sees who is stuck and answers help requests live.

<table>
  <tr>
    <td width="50%"><img src="assets/readme/dashboard.png" alt="The learner dashboard: the next exercise, level and XP, solved exercises, streak and badges." /></td>
    <td width="50%"><img src="assets/readme/exercise-pass.png" alt="The same exercise after kubectl set selector: the EndpointSlice lists three pod IPs and both checks pass." /></td>
  </tr>
  <tr>
    <td align="center">Dashboard</td>
    <td align="center">All checks pass</td>
  </tr>
</table>

Try it on [kubelab.ch](https://kubelab.ch) with 2 free lab hours. No credit card.

## Courses

| Course                 | Exercises | What you practice                                                                              |
| ---------------------- | --------: | ---------------------------------------------------------------------------------------------- |
| Linux basics           |        11 | Files, editors, YAML, permissions, processes, ports, text tools and shell scripts              |
| Containers             |         8 | Run, configure and connect containers with Podman; build and push images                       |
| Kubernetes basics      |        63 | Pods, Deployments, Services, storage, Jobs, ConfigMaps, RBAC, Helm and Kustomize               |
| Kubernetes advanced    |        15 | Autoscaling, StorageClasses, scheduling, the Gateway API and broken clusters, in the CKA style |
| Cluster administration |         6 | User certificates, kubeconfigs, crictl, CNI, static pods and datastore backups                 |
| Kubernetes security    |        26 | NetworkPolicies, AppArmor, seccomp, Pod Security, gVisor, image scanning, audit logs and Falco |

`make content-gaps` maps every exercise to the official curricula. Today the exercises cover 100% of the CKAD exam weight and 91% of the CKA and CKS weight.

## How it works

```mermaid
flowchart LR
  B[Browser] -- HTTPS --> W[Web app<br/>SvelteKit]
  B -- terminal over WebSocket --> G[Gateway]
  W --> P[(Postgres)]
  W -- setup and checks --> G
  O[Orchestrator] --> P
  O -- creates and recycles --> V[Learner VM<br/>k3s + agent]
  V -- agent dials out --> G
```

The web app holds accounts, courses, progress and billing. The orchestrator keeps a warm pool of VMs and hands one to each learner. The agent in the VM dials out to the gateway, so learner VMs accept no inbound connections. Checks are sent at check time and never stored in the VM. Details: [ADR 0001](docs/decisions/0001-lab-plane.md) (lab plane) and [ADR 0004](docs/decisions/0004-lab-security.md) (lab security).

| Path             | What                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`       | SvelteKit app: marketing pages, learner app, trainer console, admin, auth, billing and email. Owns the Postgres schema.      |
| `services/lab`   | One Go binary with three roles: `orchestrator` starts and recycles VMs, `gateway` carries terminals, `agent` runs in the VM. |
| `images/env`     | The learner machine: Debian, k3s, tools and the agent. Builds a container image locally and a cloud VM snapshot with Packer. |
| `content`        | Courses and exercises. CI runs every exercise in a real environment.                                                         |
| `deploy`         | Kustomize base, the kind overlay and the platform scripts.                                                                   |
| `docs/decisions` | Architecture decisions.                                                                                                      |

## Run it locally

You need Docker, Go 1.26, Node 26 and pnpm.

```bash
make install
```

```bash
make demo
```

`make demo` starts Postgres, Mailpit, stripe-mock and S3 in Docker, builds the learner image on the first run, seeds demo accounts and serves the app on http://localhost:5173. Labs run as local containers.

Sign in as `learner@example.test` with "Email me a code". The code arrives in Mailpit at http://localhost:58025. The other demo accounts (admin, trainer with a live workshop, a new learner) are in [`apps/web/scripts/seed.ts`](apps/web/scripts/seed.ts). `make help` lists every target.

## Tests

```bash
make check
```

```bash
make e2e
```

`make check` runs Go vet and tests, svelte-check, unit tests, the content linter and Prettier. `make e2e` runs the Playwright golden paths. `make kind-test` deploys the whole stack to a throwaway kind cluster and runs one exercise through it.

## Write an exercise

An exercise is a folder under `content/<course>/<module>/<exercise>` with three files:

- `task.yaml`: parameters, setup, checks, hints and the solution
- `README.md`: the task as the learner sees it
- `solution.md`: why the solution works

Checks are [CEL](https://cel.dev) expressions over Kubernetes objects, files, HTTP responses or command output. A shortened `task.yaml` from [Scale a Deployment](content/03-kubernetes-basics/03-deploy-and-scale/02-scale-deploy):

```yaml
title: Scale a Deployment
params:
  ns: { pick: [castle, fortress, citadel] }
  app: { pick: [knights, guards, archers] }
  replicas: { int: [3, 5] }
checks:
  - id: scaled
    title: The Deployment {{app}} runs {{replicas}} ready replicas
    k8s: { kind: deployment, name: "{{app}}", namespace: "{{ns}}" }
    expect: >-
      exists && object.spec.replicas == params.replicas &&
      object.status.?readyReplicas.orValue(0) == params.replicas
    fail: "The Deployment asks for {{object.spec.replicas}} replicas and {{object.status.readyReplicas}} are ready. Expected {{replicas}}."
solution:
  run: kubectl scale deployment {{app}} -n {{ns}} --replicas={{replicas}}
```

Prove it in a real environment: after setup the checks fail, after the solution they pass.

```bash
make content-test EX=kubernetes-basics/deploy-and-scale/scale-deploy
```

[CONTRIBUTING.md](CONTRIBUTING.md) walks through your first exercise. The format is [ADR 0005](docs/decisions/0005-content-framework.md).

## Contributing

Fixes to exercises, new exercises and bug reports are welcome.

- Found a wrong check or an unclear task? Open an [exercise issue](https://github.com/natrontech/kubelab/issues/new/choose) with the id from the URL.
- Looking for a first task? Try a [good first issue](https://github.com/natrontech/kubelab/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22), or run `make content-gaps` and write an exercise for a competency with few tasks.
- Read [CONTRIBUTING.md](CONTRIBUTING.md) before your first pull request.

## Security

Learners are root in their VM, so the VM is treated as hostile. Nothing secret goes into the image or into cloud-init. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

KubeLab is source available. The code is under the [Functional Source License 1.1](LICENSE.md) (FSL-1.1-ALv2): you may use, change and self-host it for any purpose except a competing product or service. Each release becomes Apache 2.0 two years after it ships. Code up to the tag `apache-final` stays Apache 2.0 ([NOTICE](NOTICE)).

The exercises in `content/` are under [CC BY-NC-SA 4.0](content/LICENSE): share and adapt them for non-commercial use, with credit, under the same license. Paid training needs a license from us: see [content/LICENSING.md](content/LICENSING.md).

Built and run by [Natron Tech AG](https://natron.ch) in Bern, Switzerland.

CKA, CKAD and CKS are trademarks of The Linux Foundation. KubeLab is not affiliated with The Linux Foundation.
