#!/usr/bin/env bash
# Boots one throwaway server from a snapshot and fails unless it comes up as a
# learner VM must: boot-check.sh <snapshot id>, with HCLOUD_TOKEN or
# HCLOUD_CONTEXT of the snapshot's project. make snapshot runs it on every build.
# On 2026-12-08 a snapshot with broken units passed every check of the deploy:
# warm VMs from the old snapshot kept working, and no new lab VM booted.
#
# The server has no gateway to talk to and gets no secret: user-data is
# readable by root in the guest. So the guest judges itself and powers off
# only when all is well. "off" is all that leaves the server.
set -euo pipefail
id=${1:-}
case $id in '' | *[!0-9]*) echo "usage: $0 <snapshot id>" >&2; exit 2 ;; esac
# Without either, hcloud would take whatever context is active.
[ -n "${HCLOUD_TOKEN:-}${HCLOUD_CONTEXT:-}" ] || { echo "boot check: set HCLOUD_TOKEN or HCLOUD_CONTEXT of the snapshot's project" >&2; exit 2; }

# The orchestrator lists servers by kubelab/managed-by=<its installation>, so
# it never adopts or sweeps this one.
label=kubelab/managed-by=boot-check
name=kubelab-boot-check-$id
unproven() { echo "snapshot $id is not proven to boot, the check has no $1: do not deploy it" >&2; exit 1; }

# Deletes every check server and firewall of the project: this run's, and what
# a killed run left behind. So one check at a time per project.
# shellcheck disable=SC2086 # the ids are one argument each
sweep() {
	local ids
	ids=$(hcloud server list -l "$label" -o noheader -o columns=id) || return 1
	[ -z "$ids" ] || hcloud server delete $ids >/dev/null || return 1
	# A firewall counts as in use for a minute or two after its server is gone.
	for _ in $(seq 12); do
		ids=$(hcloud firewall list -l "$label" -o noheader -o columns=id) || return 1
		[ -n "$ids" ] || return 0
		hcloud firewall delete $ids >/dev/null 2>&1 && return 0
		sleep 15
	done
	return 1
}
sweep || unproven "clean start"
cleanup() {
	trap '' INT TERM HUP
	sweep || { echo "boot check: a server or firewall may be left, delete it by hand: hcloud server list -l $label; hcloud firewall list -l $label" >&2; exit 1; }
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

# No rules: nothing comes in, as on a learner VM. Egress stays open, so k3s
# pulls its system images directly: the image holds no secret and has no user.
hcloud firewall create --name "$name" --label "$label" >/dev/null || unproven firewall
# IPv6 only and the smallest type, like a small learner VM (driver/hetzner.go).
# stdout is dropped: without an SSH key Hetzner sets a root password and hcloud prints it.
hcloud server create --name "$name" --image "$id" --type cpx12 --location fsn1 --without-ipv4 --firewall "$name" \
	--label "$label" --user-data-from-file - >/dev/null <<'GUEST' || unproven server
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
# No NTP client looks up a server the lab cannot reach (ADR 0021). Masked:
# nothing, cloud-init included, can start it.
[ "$(systemctl is-enabled systemd-timesyncd.service 2>/dev/null)" = masked ]
# Forced: nothing here is worth a clean shutdown, and a slow one would read as a failure.
poweroff -f
GUEST

echo "boot check: $name is up, waiting up to 5 minutes for it to power off"
ran='' last=''
for _ in $(seq 60); do
	last=$(hcloud server describe "$name" -o format='{{.Status}}' 2>/dev/null || true)
	case $last in
	running) ran=1 ;;
	# Only after it ran: a server that never started is off too.
	off) [ -z "$ran" ] || { echo "snapshot $id boots: lab runs, the agent unit starts and stays up, k3s has a Ready node"; exit 0; } ;;
	esac
	sleep 5
done
# Red only for a server that is still there and running. A status that could
# not be read, or a server that another run's sweep deleted, says nothing
# about the snapshot.
[ "$last" = running ] || unproven "running server at the end"
# The verdict sticks to the snapshot. The dev deploy takes the newest
# kubelab/image=env, the prod deploy only a kubelab/version that is its
# release (deploy/platform.sh): neither takes this one any more.
if hcloud image add-label --overwrite "$id" kubelab/version=does-not-boot kubelab/image=env-does-not-boot >/dev/null; then
	echo "snapshot $id does not boot: relabelled so no deploy takes it" >&2
else
	echo "snapshot $id does not boot: do not deploy it, its labels are unchanged" >&2
fi
exit 1
