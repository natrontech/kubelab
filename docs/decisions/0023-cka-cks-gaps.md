# 0023: etcd, kubeadm, image signing and mTLS in the lab

Status: accepted (2026-12-07)

## Context

The CKA and CKS maps in `content/curriculum` show competencies without a single task. Four of them need more than the k3s lab of ADR 0016 offers:

- **etcd backup and restore** (CKA). k3s keeps its state in SQLite through kine. The lab has no etcd, no `etcdctl` and no `etcdutl`.
- **Install and upgrade a cluster with kubeadm** (CKA, and "upgrade Kubernetes" in the CKS). k3s is one binary. The exams ask for `kubeadm init`, `kubeadm upgrade`, drain and uncordon.
- **Verify signed images** (CKS supply chain). cosign needs a registry for its signatures and something that enforces them at admission.
- **Pod-to-pod encryption** (CKS). ADR 0016 left it out: Cilium would replace the lab's CNI, and Istio might not fit into a small lab.

A lab reaches the internet only through the egress allowlist and the registry mirror (ADR 0004). The mirror serves docker.io, ghcr.io, quay.io, registry.k8s.io and gcr.io. Helm chart repositories outside github.com are not on the allowlist.

## Decision

### etcd tools come from the etcd image

The etcd exercise copies `etcdctl` and `etcdutl` out of `registry.k8s.io/etcd` with podman during setup, from the same tag that runs etcd. The snapshot does not change. Setup runs a second etcd as a static pod in the kubeadm layout: certificates in `/etc/kubernetes/pki/etcd`, data in `/var/lib/etcd`, client TLS on 127.0.0.1:2379. The cluster itself stays on SQLite.

### A kubeadm topology for install and upgrade

- `images/env` adds containerd, runc, the CNI plugins, crictl, and kubeadm, kubelet and kubectl for two minor versions, N-1 and N. Today that is 1.36 and 1.37, next to k3s 1.37. Every download is pinned with a checksum in `scripts/pins.sh`. Nothing is enabled.
- The control plane images of both versions are preloaded into that containerd, so `kubeadm init` and `kubeadm upgrade` do not wait on the mirror.
- Exercises with `topology: kubeadm` set `vm: true`. Setup stops k3s and starts containerd. The learner runs `kubeadm init` at N-1, installs a CNI, then upgrades the control plane and the kubelet to N.
- Cleanup, when the learner moves on, runs `kubeadm reset -f`, stops the kubelet and containerd and starts k3s again. If k3s is not healthy after that, the VM is recycled.
- `kubeadm join` and an HA control plane need a second VM. They stay out, and the course says so.

### Kyverno enforces signatures

- cosign is pinned in `scripts/pins.sh` and installed in the image.
- An exercise runs `registry:2` in the cluster, signs an image with a key pair from `cosign generate-key-pair` and pushes both. There is no Rekor and no Fulcio: a lab cannot reach them, and keyless signing needs both.
- Kyverno's `verifyImages` rule rejects unsigned images. Kyverno also serves later CKS policy tasks. The policy-controller of sigstore only verifies signatures.
- The Kyverno chart is vendored into the image. Its container images come from ghcr.io through the mirror.

### Istio for mTLS, after a measurement

- Istio in sidecar mode, with `PeerAuthentication` set to `STRICT`. The chart is vendored into the image, the images come from docker.io through the mirror.
- Istio comes last. Before the exercise is written, a measurement on a small lab decides whether it fits next to k3s and a sample workload, or whether the exercise needs a medium lab.

### Order and review

This ADR first. Then one PR each for etcd (content only), the kubeadm topology, cosign with Kyverno, and Istio. The PRs that touch `images/` or `services/` carry a security review in their body and merge only after the owner's review, without auto-merge.

## Consequences

- The snapshot grows by the kubeadm binaries, containerd, the preloaded control plane images, cosign and two charts. Each PR states the size it adds.
- kubeadm exercises cost more VM time: cleanup restarts k3s, and a failed cleanup recycles the VM.
- Content CI cannot run `vm: true` tasks (ADR 0016). The kubeadm and Istio exercises are proven with `deploy/platform.sh test dev` before merge.
- ADR 0016's "Not covered for now" list shrinks: upgrade, pod-to-pod encryption and image signing each get an exercise.
- The weekly pins grow by kubeadm, kubelet, kubectl (two minors), containerd, runc, the CNI plugins, crictl, cosign, and the Kyverno and Istio charts.
