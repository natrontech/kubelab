#!/usr/bin/env bash
# Boots one throwaway server from a snapshot and fails unless the image is
# healthy. make snapshot runs it on every build: boot-check.sh <snapshot id>,
# with HCLOUD_TOKEN of the snapshot's project.
# On 2026-12-08 a snapshot with broken units passed every check of the deploy:
# warm VMs from the old snapshot kept working, and no new lab VM booted for 9 hours.
#
# The server has no gateway to talk to and gets no secret: user-data is
# readable by root in the guest. So the guest judges itself and powers off
# only when healthy. "off" is all that leaves the server.
set -euo pipefail
id=${1:-}
case $id in '' | *[!0-9]*) echo "usage: $0 <snapshot id>" >&2; exit 2 ;; esac
[ -n "${HCLOUD_TOKEN:-}" ] || { echo "boot check: set HCLOUD_TOKEN of the snapshot's project" >&2; exit 2; }

# The orchestrator lists servers by kubelab/managed-by=<its installation>, so
# it never adopts or sweeps this one. A leftover:
#   hcloud server list -l kubelab/managed-by=boot-check
name=kubelab-boot-check-$id
labels=kubelab/managed-by=boot-check,kubelab/snapshot=$id

cleanup() {
	trap '' INT TERM
	local left
	# The firewall is free once the server is gone: hcloud waits for the delete.
	hcloud server delete "$name" >/dev/null 2>&1 || true
	hcloud firewall delete "$name" >/dev/null 2>&1 || true
	# Empty lists prove both are gone. A failed call proves nothing and lands here too.
	left=$(hcloud server list -l "$labels" -o noheader -o columns=name 2>&1 || true
		hcloud firewall list -l "$labels" -o noheader -o columns=name 2>&1 || true)
	[ -z "$left" ] || { echo "boot check: server or firewall $name may still exist, delete it by hand: $left" >&2; exit 1; }
}
trap cleanup EXIT
trap 'exit 130' INT TERM

unproven() { echo "snapshot $id is not proven to boot, the check has no $1: do not deploy it" >&2; exit 1; }
# No rules: nothing comes in, as on a learner VM. Egress stays open: the image
# holds no secret and the check reaches for nothing.
hcloud firewall create --name "$name" --label "kubelab/managed-by=boot-check" --label "kubelab/snapshot=$id" >/dev/null || unproven firewall
# IPv6 only and the smallest type, like a small learner VM (driver/hetzner.go).
# stdout is dropped: without an SSH key Hetzner sets a root password and hcloud prints it.
hcloud server create --name "$name" --image "$id" --type cpx12 --location fsn1 --without-ipv4 --firewall "$name" \
	--label "kubelab/managed-by=boot-check" --label "kubelab/snapshot=$id" --user-data-from-file - >/dev/null <<'GUEST' || unproven server
#!/bin/sh
# cloud-init runs this as root at the end of the first boot.
set -eu
lab version
# The agent, started the way the orchestrator's user-data starts it
# (driver/hetzner.go), with made-up values and a gateway nobody listens on.
mkdir -p /etc/kubelab
printf 'KUBELAB_GATEWAY=http://[::1]:9\nKUBELAB_VM=boot-check\nKUBELAB_BOOT_KEY=boot-check\n' >/etc/kubelab/agent.env
systemctl enable --now kubelab-agent.service
# k3s starts on its own: its unit is enabled in the snapshot. The orchestrator
# waits with the same command before it calls a lab ready.
kubelab-k3s wait
# The agent ran all this time without a restart.
systemctl is-active --quiet kubelab-agent.service
[ "$(systemctl show -p NRestarts --value kubelab-agent.service)" = 0 ]
poweroff
GUEST

echo "boot check: $name is up, waiting up to 5 minutes for it to power off"
for _ in $(seq 60); do
	if [ "$(hcloud server describe "$name" -o format='{{.Status}}' 2>/dev/null)" = off ]; then
		echo "snapshot $id boots: lab runs, the agent unit starts and stays up, k3s has a Ready node"
		exit 0
	fi
	sleep 5
done
echo "snapshot $id does not boot: do not deploy it" >&2
exit 1
