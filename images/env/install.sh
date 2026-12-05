#!/bin/sh
# Installs the learner environment. Used by the local container image
# (Dockerfile) and the Hetzner golden snapshot (images/env/env.pkr.hcl).
set -eu
K3S_VERSION="${K3S_VERSION:-v1.37.3+k3s1}"
HELM_VERSION="${HELM_VERSION:-v4.3.2}"
YQ_VERSION="${YQ_VERSION:-v4.54.3}"
arch="$(dpkg --print-architecture)"

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends \
  ca-certificates curl wget bash-completion vim nano less jq git iproute2 iptables \
  procps psmisc dnsutils iputils-ping netcat-openbsd tree tmux dtach openssl gzip tar file man-db
rm -rf /var/lib/apt/lists/*

suffix=""; [ "$arch" = arm64 ] && suffix="-arm64"
curl -fsSL -o /usr/local/bin/k3s "https://github.com/k3s-io/k3s/releases/download/${K3S_VERSION}/k3s${suffix}"
chmod +x /usr/local/bin/k3s
for l in kubectl crictl ctr; do ln -sf k3s "/usr/local/bin/$l"; done

curl -fsSL "https://get.helm.sh/helm-${HELM_VERSION}-linux-${arch}.tar.gz" | tar -xz -C /tmp
install /tmp/linux-${arch}/helm /usr/local/bin/helm && rm -rf /tmp/linux-${arch}
curl -fsSL -o /usr/local/bin/yq "https://github.com/mikefarah/yq/releases/download/${YQ_VERSION}/yq_linux_${arch}"
chmod +x /usr/local/bin/yq

mkdir -p /etc/rancher/k3s /var/lib/kubelab /root/exercise
cat > /etc/rancher/k3s/config.yaml <<'CFG'
write-kubeconfig-mode: "0644"
node-name: kubelab
disable:
  - metrics-server
CFG

cat >> /root/.bashrc <<'RC'
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
source <(kubectl completion bash)
alias k=kubectl
complete -o default -F __start_kubectl k
export PS1='\[\e[1;36m\]kubelab\[\e[0m\]:\[\e[1;34m\]\w\[\e[0m\]\$ '
RC
cat > /etc/motd <<'MOTD'

  Welcome to KubeLab. This environment is yours: you are root.
  kubectl, helm, k (alias), jq, yq, vim and nano are ready.

MOTD
