# 0016: CKS exercises on the k3s lab

Status: accepted (2026-12-06)

## Context

The CKS (Certified Kubernetes Security Specialist) curriculum is at Kubernetes 1.37 (`CKS_Curriculum v1.37.pdf` in github.com/cncf/curriculum, checked 2026-12-06). The PDF weights Cluster Setup 15%, Cluster Hardening 15%, System Hardening 10%, Minimize Microservice Vulnerabilities 20%, Supply Chain Security 20% and Monitoring, Logging and Runtime Security 20%. The repository's `cks/README.md` swaps the first and third weight (10% and 15%); we follow the PDF, as the Linux Foundation's exam page does.

The exam takes 2 hours for 15 to 20 tasks on kubeadm clusters, reached over SSH from a remote desktop. Candidates must have passed the CKA before. Allowed docs include kubernetes.io, falco.org, the bom CLI reference, etcd.io, ingress-nginx, Cilium and Istio.

A KubeLab lab is one Debian 13 VM with a single-node k3s cluster, the learner is root, and the VM reaches the internet only through the egress allowlist and the registry mirror (ADR 0004). The CKS asks for things no other course needs: API server flags, kernel security modules, a sandboxed runtime and security tools.

## Decision

### The cluster stays k3s

CKS exercises run on the same lab as every other course. k3s runs the API server inside its own process, so:

- API server and kubelet flags go into `/etc/rancher/k3s/config.yaml` under `kube-apiserver-arg` and `kubelet-arg`, and `systemctl restart k3s` applies them. On kubeadm the same flags live in `/etc/kubernetes/manifests/kube-apiserver.yaml`. Every exercise that changes a flag names both places.
- Policy files (audit policy, encryption config) go under `/etc/kubernetes/`, as on kubeadm.
- The datastore is SQLite through kine, not etcd. To see whether a Secret is encrypted at rest, the learner reads it with `sqlite3` instead of `etcdctl`.
- `config.yaml` belongs to the learner. The image's own settings move to `config.yaml.d/00-kubelab.yaml`. A saved lab now also keeps `/etc/rancher/k3s/config.yaml` and `/etc/kubernetes`: without them, a cluster with encrypted Secrets would start without its key and fail to read them.
- `kubelab-k3s restart` restarts k3s with and without systemd, so setups and solutions run in the container too.

### Tools in the image

The install script adds these to the container image and the snapshot. Each download is pinned and checked like k3s. None runs on its own.

| Tool | Version | For | Network at run time |
|---|---|---|---|
| AppArmor (`apparmor`) | Debian 13 | Load profiles for pods | none |
| `sqlite3` | Debian 13 | Read the k3s datastore | none |
| kube-bench | v0.17.0 | CIS benchmark, `k3s-cis-1.9` | none |
| Trivy | v0.76.2 | Scan images in k3s's containerd | the vulnerability DB from ghcr.io |
| kubesec | v2.15.0 | Static analysis of manifests | its JSON schema from raw.githubusercontent.com, at every scan |
| bom | v0.8.0 | SPDX SBOMs from image archives | none |
| Falco | 0.45.2 | Runtime detection with modern eBPF | none |
| gVisor | release-20261123.0 | `runsc` handler in containerd | none |

- **Trivy** reads images from k3s's containerd: `/etc/bash.bashrc` sets `CONTAINERD_ADDRESS` and `CONTAINERD_NAMESPACE`, and turns off Trivy's version check and telemetry. A plain `trivy image` would pull from Docker Hub, which a lab cannot reach. The vulnerability DB (about 1.8 GB unpacked) downloads at the first scan, in about 40 s. Trivy's default source is `mirror.gcr.io`, which a lab cannot resolve, and Trivy does not fall back on its own. So `/etc/bash.bashrc` also sets `TRIVY_DB_REPOSITORY` and `TRIVY_JAVA_DB_REPOSITORY` to `ghcr.io`, already on the allowlist. The DB is not baked in: it is large and out of date within a day. A saved lab leaves it out too.
- **bom** builds SBOMs from `podman save` archives. `bom generate --image` pulls from the registry itself and fails behind the allowlist.
- **Falco** uses the modern eBPF probe: no kernel module, no driver download, no falcoctl. A `falco.service` unit is installed but not enabled, because Falco costs CPU on a 1 vCPU lab.
- **gVisor** gets a containerd drop-in, `config-v3.toml.d/10-runsc.toml`, with the handler `runsc`. Creating the RuntimeClass is part of the exercise.
- **kubesec** downloads its JSON schema at every scan and has no switch to skip it. Offline it scores 0 with "failed downloading schema". raw.githubusercontent.com is on the allowlist already.
- The egress allowlist does not change.

### Exercises that need a VM

AppArmor works only on a real VM. The docker driver, used locally and in content CI, shares the host's kernel: Docker Desktop has no AppArmor, and AppArmor from inside a privileged container on a CI runner is not proven. kube-bench reads k3s's flags from the systemd journal, which the container does not have, so some of its results are wrong there. Its exercise checks the settings themselves and runs in both.

A task sets `vm: true` for this. `make content-test` skips such a task when the environment has no systemd and says so. `deploy/platform.sh test dev <exercise>` runs it in a real VM. Learners always get a VM.

### Not covered for now

- **Upgrade Kubernetes.** A k3s upgrade swaps one binary; the exam asks for `kubeadm upgrade` with drain and uncordon. An exercise needs a kubeadm topology in the lab.
- **Pod-to-pod encryption with Cilium or Istio.** Cilium replaces the lab's CNI, and Istio needs more than the 2 GB of a small lab. Both are possible on a medium lab with their own topology.
- **Image signing.** cosign needs a registry to hold signatures. Allowed registries are covered with a ValidatingAdmissionPolicy instead.

## Consequences

- The local container image grows from 971 MB to 1.56 GB. The tools alone take about 410 MB: Trivy 156 MB, gVisor 91 MB, Falco 54 MB, kube-bench 55 MB, bom 41 MB, kubesec 15 MB. The snapshot grows by about the same.
- Learners practise CKS skills on k3s paths. The README of each exercise names the kubeadm path, so the exam's files are no surprise.
- Content CI does not run `vm: true` tasks. They are proven in real VMs before merge and by the platform test.
- If k3s does not start with a saved `config.yaml`, the restore moves it to `/root/k3s-config.yaml.broken` and starts without it. The learner gets a terminal and the saved data, and can fix the file. Images from before this ADR keep their own `config.yaml` on restore: it holds the node name.
- New weekly pins in `scripts/pins.sh`: kube-bench, Trivy, kubesec, bom, Falco, gVisor. bom's sums come from GitHub's asset digests, Falco's from archives with a valid GPG signature, gVisor's from its sha512 files. pins.sh offers a release once it is 7 days old.
