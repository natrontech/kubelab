<p align="center">
  <a href="https://kubelab.ch"><img height="110" src="assets/kubelab-logo.png" alt="KubeLab" /></a>
</p>

<h1 align="center">KubeLab</h1>

<p align="center">Learn Kubernetes and Linux on a real machine, in your browser.</p>

<p align="center">
  <a href="https://github.com/natrontech/kubelab/actions/workflows/ci.yml"><img src="https://github.com/natrontech/kubelab/actions/workflows/ci.yml/badge.svg?branch=v2" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/natrontech/kubelab" alt="License" /></a>
</p>

Every learner gets a disposable VM with k3s and the usual tools. A terminal opens in the browser, the exercise sits next to it, and checks run inside the machine when you press Check. Courses follow what CKAD and CKS cover. Teams run live workshops with a join code and see who is stuck.

KubeLab is built and run by [Natron Tech AG](https://natron.io) in Bern.

## What is in this repository

| Path             | What                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`       | SvelteKit app: marketing pages, learner app, instructor console, admin, auth, billing and email. Owns the Postgres schema.   |
| `services/lab`   | One Go binary with three roles: `orchestrator` starts and recycles VMs, `gateway` carries terminals, `agent` runs in the VM. |
| `images/env`     | The learner machine: Debian, k3s, tools and the agent. Builds a container image locally and a Hetzner snapshot with Packer.  |
| `content`        | Courses and exercises in Markdown with check scripts. CI runs every exercise in a real environment.                          |
| `deploy`         | Kustomize base and a kind overlay.                                                                                           |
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

Each exercise is a folder under `content/<course>/<module>/<exercise>` with `task.yaml`, `README.md` and `solution.md` (task format v3, [ADR 0005](docs/decisions/0005-content-framework.md)). `task.yaml` holds the parameters, setup, checks, hints and solution. Checks are CEL expressions over Kubernetes objects, files, HTTP responses or command output; `lab check` evaluates them in the learner's VM. Folder prefixes like `02-` set the order and are not part of the id. `make content-lint` validates the format and renders every task for three seeds. `make content-test` proves each task in a real environment: after setup the checks fail, after the solution they pass. The `exercise-authoring` skill in `.claude/skills` has the details.

## Security

Learners are root in their VM. Nothing secret goes into the image or into cloud-init. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

[Apache 2.0](LICENSE)
