#!/bin/sh
# Installs the learner environment. Used by the local container image
# (Dockerfile) and the Hetzner golden snapshot (images/env/env.pkr.hcl).
set -eu
K3S_VERSION="${K3S_VERSION:-v1.37.3+k3s1}"
HELM_VERSION="${HELM_VERSION:-v4.3.2}"
YQ_VERSION="${YQ_VERSION:-v4.54.3}"
arch="$(dpkg --print-architecture)"
# sha256 of each download, from the release's own checksum files. A version
# bump changes these too: a mismatch stops the build.
case "$arch" in
amd64)
  K3S_SHA256=08ff1663d3e1aa392785c3d8928a33b296ccb6753037e00b490ce35a9810ec3c
  HELM_SHA256=d1c0278d46beab79582d7e50f5b3dc206944ba8e577cde618513fd07daa53983
  YQ_SHA256=129534601871538efe0ba4c5e62a34fb1d5f469bcb975c4fddeb467d82974973 ;;
arm64)
  K3S_SHA256=7bbdc4f00188922273a26ab6309a9faa5ae197bd9665a2c30f9449a51693af84
  HELM_SHA256=df31cb61680ef728f82c770e5280dd565617bee6b039d37e85c677288be4bbb0
  YQ_SHA256=89f69310b61b68d1245065a1241d1fc843f7a36cd6103ffd77ad987613bd1b67 ;;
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

mkdir -p /etc/rancher/k3s /var/lib/kubelab /root/exercise
cat > /etc/rancher/k3s/config.yaml <<'CFG'
write-kubeconfig-mode: "0644"
node-name: kubelab
CFG
# Traefik serves the Gateway API from the first boot. Turning it on later
# upgrades the chart and restarts Traefik, which took minutes in CI. Lab
# archives leave server/manifests out, so a restored lab keeps this file.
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
    providers:
      kubernetesGateway:
        enabled: true
YAML

cat >> /root/.bashrc <<'RC'
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
source <(kubectl completion bash)
alias k=kubectl
complete -o default -F __start_kubectl k
export PS1='\[\e[1;36m\]kubelab\[\e[0m\]:\[\e[1;34m\]\w\[\e[0m\]\$ '
RC
cat > /etc/motd <<'MOTD'

  Welcome to KubeLab. This environment is yours: you are root.
  kubectl, helm, k (alias), podman (also as docker), jq, yq, vim and nano
  are ready.

MOTD
