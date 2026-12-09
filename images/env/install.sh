#!/bin/sh
# Installs the learner environment. Used by the local container image
# (Dockerfile) and the Hetzner golden snapshot (images/env/env.pkr.hcl).
set -eu
K3S_VERSION="${K3S_VERSION:-v1.37.3+k3s1}"
HELM_VERSION="${HELM_VERSION:-v4.3.2}"
YQ_VERSION="${YQ_VERSION:-v4.54.3}"
# CKS tools (ADR 0016).
KUBE_BENCH_VERSION="${KUBE_BENCH_VERSION:-v0.17.0}"
TRIVY_VERSION="${TRIVY_VERSION:-v0.76.2}"
KUBESEC_VERSION="${KUBESEC_VERSION:-v2.15.0}"
BOM_VERSION="${BOM_VERSION:-v0.8.0}"
FALCO_VERSION="${FALCO_VERSION:-0.45.2}"
GVISOR_VERSION="${GVISOR_VERSION:-release-20261123.2}"
arch="$(dpkg --print-architecture)"
# sha256 of each download, from the release's own checksum files. A version
# bump changes these too: a mismatch stops the build. bom's sums are GitHub's
# asset digests. Falco publishes signatures only: its sums are of archives whose
# GPG signature scripts/pins.sh checked. gVisor publishes sha512.
case "$arch" in
amd64)
  K3S_SHA256=08ff1663d3e1aa392785c3d8928a33b296ccb6753037e00b490ce35a9810ec3c
  HELM_SHA256=d1c0278d46beab79582d7e50f5b3dc206944ba8e577cde618513fd07daa53983
  YQ_SHA256=129534601871538efe0ba4c5e62a34fb1d5f469bcb975c4fddeb467d82974973
  KUBE_BENCH_SHA256=6cdba6e4a191beca209270b4ff8d4f49405a865532b648f29c3b97ab110567ff
  TRIVY_SHA256=bc0fc726e017b8927a62b2d3531d7a84ee01769daf5c99ed866dced54089fdbf
  KUBESEC_SHA256=69a03d83c53112499971755de4741d149d9ed0ab5cdea4682efb5cf95c6ef8e7
  BOM_SHA256=cafd00b75a8df860fec54d19b9e24fb48556c0848d0abf9e40cd2eabb11a8710
  FALCO_SHA256=b2e9961e51601095765c6c644329673e6af2f06c02357d0e77da0f680e4910da
  GVISOR_SHA512=bd0c27a0ad9489d5df82bce740512311db01755e2bc5be66564bbdf8febddf8eec46881a1d02fc79f7b2d167b6a320dc7596259df4d20f2e8dcf36db2273e967
  uarch=x86_64 tarch=64bit ;;
arm64)
  K3S_SHA256=7bbdc4f00188922273a26ab6309a9faa5ae197bd9665a2c30f9449a51693af84
  HELM_SHA256=df31cb61680ef728f82c770e5280dd565617bee6b039d37e85c677288be4bbb0
  YQ_SHA256=89f69310b61b68d1245065a1241d1fc843f7a36cd6103ffd77ad987613bd1b67
  KUBE_BENCH_SHA256=e711180a24be81e69dc6f18ca3f8ebeac2614b78696ffe26887d923b66a232c0
  TRIVY_SHA256=ab9d51f86e6a5fb936f605faff6b593ac51bc378fff4d3e8b9d58358b9c367c3
  KUBESEC_SHA256=062022450df830854747e705421b307b7d0db1ea2527a37a104d27cd0681936d
  BOM_SHA256=921ad8ecd43b79b6f33122a6e85cb2a663e47b54007f08aceaf4e844a9c007cd
  FALCO_SHA256=5bd79b879f07b605f02f57841c1b6dcda1604eb3da9aec80611ac52e9e3aa84f
  GVISOR_SHA512=d2dc0e7456f80d47e52fdc6f84b820fb50f3c44c137e9e48b37ed692680b6dddc3335e8cbf65b5bc5851aa75e9da410b7b1cd21a5be402714456a23d070bd757
  uarch=aarch64 tarch=ARM64 ;;
*) echo "unsupported architecture $arch" >&2; exit 1 ;;
esac
verify() { echo "$1  $2" | sha256sum -c - >/dev/null || { echo "checksum mismatch: $2" >&2; exit 1; }; }

export DEBIAN_FRONTEND=noninteractive
# On a fresh VM, cloud-init may still hold the dpkg lock when Packer starts: wait for it.
apt_get() { apt-get -o DPkg::Lock::Timeout=300 "$@"; }
apt_get update
# The container's base is pinned, the snapshot's is Hetzner's current image: both get today's fixes.
# Keep the base image's changed config files: no prompt, no replaced file.
apt_get full-upgrade -y -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold
apt_get install -y --no-install-recommends \
  ca-certificates curl wget bash-completion vim nano less jq git iproute2 iptables \
  procps psmisc dnsutils iputils-ping netcat-openbsd tree tmux dtach openssl gzip tar file man-db
# CKS course: AppArmor profiles, the k3s datastore (kine on SQLite), the gVisor
# archive, sudo rules to take away.
apt_get install -y --no-install-recommends apparmor sqlite3 bzip2 sudo
# Containers course: Podman with a docker command. netavark needs nft,
# aardvark-dns resolves container names on a network, catatonit is --init.
apt_get install -y --no-install-recommends podman podman-docker aardvark-dns catatonit nftables
rm -rf /var/lib/apt/lists/*
mkdir -p /etc/containers/registries.conf.d
# Short names like nginx mean Docker Hub, as with docker. Each VM's user-data adds
# the registry mirror (driver/hetzner.go). nodocker silences podman-docker's notice.
cat > /etc/containers/registries.conf.d/10-kubelab.conf <<'CFG'
unqualified-search-registries = ["docker.io"]
CFG
touch /etc/containers/nodocker

suffix=""; [ "$arch" = arm64 ] && suffix="-arm64"
curl -fsSL -o /usr/local/bin/k3s "https://github.com/k3s-io/k3s/releases/download/${K3S_VERSION}/k3s${suffix}"
verify "$K3S_SHA256" /usr/local/bin/k3s
chmod +x /usr/local/bin/k3s
for l in kubectl crictl ctr; do ln -sf k3s "/usr/local/bin/$l"; done

curl -fsSL -o /tmp/helm.tgz "https://get.helm.sh/helm-${HELM_VERSION}-linux-${arch}.tar.gz"
verify "$HELM_SHA256" /tmp/helm.tgz
tar -xzf /tmp/helm.tgz -C /tmp && rm /tmp/helm.tgz
install /tmp/linux-${arch}/helm /usr/local/bin/helm && rm -rf /tmp/linux-${arch}
curl -fsSL -o /usr/local/bin/yq "https://github.com/mikefarah/yq/releases/download/${YQ_VERSION}/yq_linux_${arch}"
verify "$YQ_SHA256" /usr/local/bin/yq
chmod +x /usr/local/bin/yq

# CKS tools (ADR 0016). None runs on its own: the learner starts them.
gh=https://github.com
curl -fsSL -o /tmp/kb.tgz "$gh/aquasecurity/kube-bench/releases/download/${KUBE_BENCH_VERSION}/kube-bench_${KUBE_BENCH_VERSION#v}_linux_${arch}.tar.gz"
verify "$KUBE_BENCH_SHA256" /tmp/kb.tgz
# kube-bench looks for its benchmarks in /etc/kube-bench/cfg.
mkdir -p /etc/kube-bench
tar -xzf /tmp/kb.tgz -C /etc/kube-bench cfg && tar -xzf /tmp/kb.tgz -C /usr/local/bin kube-bench && rm /tmp/kb.tgz
curl -fsSL -o /tmp/trivy.tgz "$gh/aquasecurity/trivy/releases/download/${TRIVY_VERSION}/trivy_${TRIVY_VERSION#v}_Linux-${tarch}.tar.gz"
verify "$TRIVY_SHA256" /tmp/trivy.tgz
tar -xzf /tmp/trivy.tgz -C /usr/local/bin trivy && rm /tmp/trivy.tgz
curl -fsSL -o /tmp/kubesec.tgz "$gh/controlplaneio/kubesec/releases/download/${KUBESEC_VERSION}/kubesec_linux_${arch}.tar.gz"
verify "$KUBESEC_SHA256" /tmp/kubesec.tgz
tar -xzf /tmp/kubesec.tgz -C /usr/local/bin kubesec && rm /tmp/kubesec.tgz
curl -fsSL -o /usr/local/bin/bom "$gh/kubernetes-sigs/bom/releases/download/${BOM_VERSION}/bom-${arch}-linux"
verify "$BOM_SHA256" /usr/local/bin/bom
chmod +x /usr/local/bin/bom
# Falco: the binary, its rules and the container plugin. Modern eBPF needs no
# kernel module and no driver download. falcoctl and the driver sources stay out.
f="falco-${FALCO_VERSION}-${uarch}"
curl -fsSL -o /tmp/falco.tgz "https://download.falco.org/packages/bin/${uarch}/${f}.tar.gz"
verify "$FALCO_SHA256" /tmp/falco.tgz
tar -xzf /tmp/falco.tgz -C / --strip-components=1 "$f/usr/bin/falco" "$f/etc/falco" "$f/usr/share/falco" && rm /tmp/falco.tgz
mkdir -p /etc/systemd/system
cat > /etc/systemd/system/falco.service <<'UNIT'
[Unit]
Description=Falco runtime security (modern eBPF)
After=k3s.service

[Service]
ExecStart=/usr/bin/falco
Restart=on-failure

[Install]
WantedBy=multi-user.target
UNIT
# gVisor: runsc, its containerd shim and the sidecars runsc starts. k3s's
# containerd gets the handler runsc; the RuntimeClass is the learner's job.
curl -fsSL -o /tmp/gvisor.tbz "https://storage.googleapis.com/gvisor/releases/release/${GVISOR_VERSION#release-}/${uarch}/gvisor.tar.bz2"
echo "$GVISOR_SHA512  /tmp/gvisor.tbz" | sha512sum -c - >/dev/null || { echo "checksum mismatch: gvisor" >&2; exit 1; }
tar -xjf /tmp/gvisor.tbz -C /usr/local/bin runsc containerd-shim-runsc-v1 gvisor-bin/gvisor_sentry \
  gvisor-bin/gvisor-proc-umounter gvisor-bin/gvisor-sentry-prewarmer gvisor-bin/runsc-fd-parking && rm /tmp/gvisor.tbz
mkdir -p /var/lib/rancher/k3s/agent/etc/containerd/config-v3.toml.d
cat > /var/lib/rancher/k3s/agent/etc/containerd/config-v3.toml.d/10-runsc.toml <<'TOML'
version = 3
[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runsc]
  runtime_type = "io.containerd.runsc.v1"
TOML

mkdir -p /etc/rancher/k3s/config.yaml.d /var/lib/kubelab /root/exercise
# config.yaml is the learner's (CKS exercises add API server flags there), and a
# saved lab keeps it. The image's own settings live in drop-ins.
cat > /etc/rancher/k3s/config.yaml.d/00-kubelab.yaml <<'CFG'
write-kubeconfig-mode: "0644"
node-name: kubelab
CFG
cat > /etc/rancher/k3s/config.yaml <<'CFG'
# k3s server settings. API server flags go under kube-apiserver-arg, kubelet
# flags under kubelet-arg. Apply them with: systemctl restart k3s
CFG
# Traefik serves the Gateway API from the first boot. Turning it on later
# upgrades the chart and restarts Traefik, which took minutes in CI. Lab
# archives leave server/manifests out, so a restored lab keeps this file.
# Traefik skips its version check and usage report: the lab cannot reach them,
# and each refused lookup counts toward an abuse flag (ADR 0021).
install -d -m 0700 /var/lib/rancher/k3s/server
mkdir -p /var/lib/rancher/k3s/server/manifests
cat > /var/lib/rancher/k3s/server/manifests/traefik-config.yaml <<'YAML'
apiVersion: helm.cattle.io/v1
kind: HelmChartConfig
metadata:
  name: traefik
  namespace: kube-system
spec:
  valuesContent: |-
    global:
      checkNewVersion: false
      sendAnonymousUsage: false
    providers:
      kubernetesGateway:
        enabled: true
YAML
# No NTP client: the Hetzner Firewall drops NTP, so the base image's
# timesyncd only kept looking up its server, a refused lookup each time
# (ADR 0021). The clock runs on kvm-clock, set from the host at boot. A
# symlink, not systemctl: the container image has no systemd.
ln -sf /dev/null /etc/systemd/system/systemd-timesyncd.service

cat >> /root/.bashrc <<'RC'
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
source <(kubectl completion bash)
alias k=kubectl
complete -o default -F __start_kubectl k
export PS1='\[\e[1;36m\]kubelab\[\e[0m\]:\[\e[1;34m\]\w\[\e[0m\]\$ '
RC
# Every shell, also one with the .bashrc of a lab saved before these lines:
# Trivy and ctr see the images of the cluster's containerd. Trivy skips its
# version check and telemetry, which the lab cannot reach.
cat >> /etc/bash.bashrc <<'RC'
export CONTAINERD_ADDRESS=/run/k3s/containerd/containerd.sock CONTAINERD_NAMESPACE=k8s.io
export TRIVY_SKIP_VERSION_CHECK=true TRIVY_DISABLE_TELEMETRY=true
# Trivy's default DB source, mirror.gcr.io, is not on the egress allowlist (ADR 0016).
export TRIVY_DB_REPOSITORY=ghcr.io/aquasecurity/trivy-db:2 TRIVY_JAVA_DB_REPOSITORY=ghcr.io/aquasecurity/trivy-java-db:1
RC
cat > /etc/motd <<'MOTD'

  Welcome to KubeLab. This environment is yours: you are root.
  kubectl, helm, k (alias), podman (also as docker), jq, yq, vim and nano
  are ready. For security work: trivy, kube-bench, kubesec, bom, falco,
  runsc (gVisor), apparmor_parser and sqlite3.

MOTD
