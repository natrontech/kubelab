# Hetzner golden snapshot of the learner environment. Same install script as
# the container image. Build: make snapshot (needs HCLOUD_TOKEN of the kubelab
# project). The build server is deleted by Packer when it finishes.
packer {
  required_plugins {
    hcloud = {
      source  = "github.com/hetznercloud/hcloud"
      version = ">= 1.6.0"
    }
  }
}

variable "version" {
  type    = string
  default = "dev"
}
variable "location" {
  type    = string
  default = "fsn1"
}
# The smallest type: a snapshot works on every type with an equal or larger disk.
variable "server_type" {
  type    = string
  default = "cpx12"
}
# Egress (ADR 0004). Empty means direct internet, for a first test only.
variable "registry_mirror" {
  type    = string
  default = ""
}
variable "egress_resolver" {
  type    = string
  default = ""
}

source "hcloud" "env" {
  image         = "debian-13"
  location      = var.location
  server_type   = var.server_type
  ssh_username  = "root"
  server_name   = "kubelab-packer-${var.version}"
  server_labels = { "kubelab/managed-by" = "packer" }
  snapshot_name = "kubelab-env-${var.version}"
  snapshot_labels = {
    "kubelab/image"   = "env"
    "kubelab/version" = var.version
  }
}

build {
  sources = ["source.hcloud.env"]

  provisioner "file" {
    source      = "${path.root}/../../services/lab/bin/lab-linux-amd64"
    destination = "/tmp/lab"
  }
  provisioner "file" {
    sources     = ["${path.root}/install.sh", "${path.root}/kubelab-k3s", "${path.root}/systemd/k3s.service", "${path.root}/systemd/kubelab-agent.service"]
    destination = "/tmp/"
  }
  provisioner "shell" {
    environment_vars = ["MIRROR=${var.registry_mirror}", "RESOLVER=${var.egress_resolver}"]
    inline = [
      "set -eu",
      "sh /tmp/install.sh",
      "install -m 0755 /tmp/lab /usr/local/bin/lab",
      "install -m 0755 /tmp/kubelab-k3s /usr/local/bin/kubelab-k3s",
      "install -m 0644 /tmp/k3s.service /tmp/kubelab-agent.service /etc/systemd/system/",
      "systemctl daemon-reload && systemctl enable k3s.service",
      # Pull-through mirror for every registry k3s pulls from.
      "if [ -n \"$MIRROR\" ]; then printf 'mirrors:\\n' > /etc/rancher/k3s/registries.yaml; for r in docker.io ghcr.io quay.io registry.k8s.io gcr.io; do printf '  %s:\\n    endpoint: [\"https://%s\"]\\n' \"$r\" \"$MIRROR\" >> /etc/rancher/k3s/registries.yaml; done; fi",
      # ponytail: assumes systemd-resolved; check on the first real build.
      "if [ -n \"$RESOLVER\" ]; then mkdir -p /etc/systemd/resolved.conf.d && printf '[Resolve]\\nDNS=%s\\nFallbackDNS=\\n' \"$RESOLVER\" > /etc/systemd/resolved.conf.d/kubelab.conf; fi",
      # No inbound access: the agent dials out. Fresh identity on every boot.
      "systemctl disable ssh.service ssh.socket 2>/dev/null || true",
      "rm -f /etc/ssh/ssh_host_* /root/.ssh/authorized_keys",
      "cloud-init clean --logs --seed",
      "truncate -s 0 /etc/machine-id",
      "rm -rf /tmp/*",
    ]
  }
}
