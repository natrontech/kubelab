# Hetzner golden snapshot of the learner environment. Same install script as
# the container image. Build: make snapshot (needs HCLOUD_TOKEN of the kubelab
# project). The build server is deleted by Packer when it finishes.
packer {
  required_plugins {
    hcloud = {
      source  = "github.com/hetznercloud/hcloud"
      version = "= 1.8.2" # pinned: the snapshot must not change with a plugin release
    }
  }
}

variable "version" {
  type    = string
  default = "dev"
}
# sha256sum lines of every upload, by its name in /tmp. make snapshot passes
# them, so they don't travel through the uploads they check.
variable "sha256sums" {
  type = string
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
    destination = "/tmp/lab-linux-amd64"
  }
  provisioner "file" {
    source      = "${path.root}/../../services/lab/bin/kubelab-demo-linux-amd64"
    destination = "/tmp/kubelab-demo-linux-amd64"
  }
  provisioner "file" {
    sources     = ["${path.root}/install.sh", "${path.root}/kubelab-k3s", "${path.root}/systemd/k3s.service", "${path.root}/systemd/kubelab-agent.service"]
    destination = "/tmp/"
  }
  provisioner "shell" {
    inline = [
      "set -eu",
      # On 2026-12-08 the file provisioner left truncated files without an error
      # and the snapshot shipped empty units.
      "cd /tmp && echo '${var.sha256sums}' | sha256sum -c --strict -",
      "sh /tmp/install.sh",
      "install -m 0755 /tmp/lab-linux-amd64 /usr/local/bin/lab",
      "install -m 0755 /tmp/kubelab-demo-linux-amd64 /usr/local/bin/kubelab-demo",
      "install -m 0755 /tmp/kubelab-k3s /usr/local/bin/kubelab-k3s",
      "install -m 0644 /tmp/k3s.service /tmp/kubelab-agent.service /etc/systemd/system/",
      "systemctl daemon-reload && systemctl enable k3s.service",
      # Resolver and registry mirror come with each VM's user-data (driver/hetzner.go).
      # No inbound access: the agent dials out. Fresh identity on every boot.
      "systemctl disable ssh.service ssh.socket 2>/dev/null || true",
      "rm -f /etc/ssh/ssh_host_* /root/.ssh/authorized_keys",
      "cloud-init clean --logs --seed",
      "truncate -s 0 /etc/machine-id",
      "rm -rf /tmp/*",
    ]
  }
}
