#!/usr/bin/env bash
# boot-check.sh against a fake hcloud: no Hetzner, no waiting. A healthy
# snapshot never takes the red paths, so only this test keeps them working.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bin=$(mktemp -d)
trap 'rm -f "$bin"/*; rmdir "$bin"' EXIT
# The fake keeps the project's servers and firewalls in two files, and what a
# red check writes on the snapshot in a third. STATUS is what describe answers,
# call by call, and the last word stays: "gone" is a server that is no longer
# there, so describe fails. CREATE=no, DELETE=no and RELABEL=no fail those calls.
# BUSY=2 refuses to delete a firewall twice, as Hetzner does for a while after
# the server is gone.
cat >"$bin/hcloud" <<'FAKE'
#!/bin/sh
d=$(dirname "$0")
case "$1 $2" in
"server list" | "firewall list") cat "$d/$1" ;;
"firewall create") echo 6 >>"$d/firewall" ;;
# The guest script must parse, and the root password must not reach the output.
"server create") sh -n && [ "${CREATE:-}" != no ] && echo 7 >>"$d/server" && echo "Root password: hunter2" ;;
"firewall delete" | "server delete")
	if [ "$1" = firewall ] && [ "$(wc -l <"$d/busy")" -lt "${BUSY:-0}" ]; then echo >>"$d/busy"; exit 1; fi
	[ "${DELETE:-}" != no ] && : >"$d/$1"
	;;
"image add-label") [ "${RELABEL:-}" != no ] && shift 2 && echo "$*" >"$d/labels" ;;
"server describe")
	read -r now rest <"$d/status"
	[ -z "$rest" ] || echo "$rest" >"$d/status"
	[ "$now" != gone ] && echo "$now"
	;;
esac
FAKE
printf '#!/bin/sh\n' >"$bin/sleep"
chmod +x "$bin/hcloud" "$bin/sleep"

# check <name> <exit code> <text in the output> [labels written], with the
# fake's settings in the environment. LEFT=yes starts with a server and a
# firewall of a killed run.
check() {
	local rc=0 out
	echo "$STATUS" >"$bin/status"
	: >"$bin/server"
	: >"$bin/firewall"
	: >"$bin/labels"
	: >"$bin/busy"
	[ -z "${LEFT:-}" ] || { echo 4 >"$bin/server"; echo 5 >"$bin/firewall"; }
	out=$(HCLOUD_TOKEN=fake PATH=$bin:$PATH "$here/boot-check.sh" 42 2>&1) || rc=$?
	[ "$rc" = "$2" ] || { echo "FAIL $1: exit $rc, want $2: $out"; exit 1; }
	case $out in *"$3"*) ;; *) echo "FAIL $1: no '$3' in: $out"; exit 1 ;; esac
	case $out in *password*) echo "FAIL $1: the root password is in the output"; exit 1 ;; esac
	# Whatever happened, no server and no firewall is left.
	if [ -z "${DELETE:-}${STUCK:-}" ] && { [ -s "$bin/server" ] || [ -s "$bin/firewall" ]; }; then echo "FAIL $1: a server or firewall is left"; exit 1; fi
	# Only a server that ran and stayed up marks the snapshot.
	[ "$(cat "$bin/labels")" = "${4:-}" ] || { echo "FAIL $1: labels written: '$(cat "$bin/labels")', want '${4:-}'"; exit 1; }
	echo "ok $1"
}
STATUS="running off" check "a server that runs and powers off passes" 0 "snapshot 42 boots"
STATUS="running off" LEFT=yes check "what a killed run left behind goes too" 0 "snapshot 42 boots"
STATUS="running off" BUSY=2 check "a firewall still in use goes a little later" 0 "snapshot 42 boots"
STATUS=running check "a server that stays up fails and marks the snapshot" 1 "snapshot 42 does not boot: relabelled so no deploy takes it" \
	"--overwrite 42 kubelab/version=does-not-boot kubelab/image=env-does-not-boot"
STATUS=running RELABEL=no check "a snapshot it cannot mark fails and says so" 1 "snapshot 42 does not boot: do not deploy it, its labels are unchanged"
STATUS=off check "a server that never ran proves nothing" 1 "snapshot 42 is not proven to boot"
STATUS="running gone" check "a server that disappears mid-wait proves nothing" 1 "snapshot 42 is not proven to boot"
STATUS=off CREATE=no check "no server proves nothing" 1 "snapshot 42 is not proven to boot"
STATUS="running off" LEFT=yes DELETE=no check "a start with leftovers it cannot delete proves nothing" 1 "snapshot 42 is not proven to boot"
STATUS="running off" DELETE=no check "a server it cannot delete fails a green check" 1 "delete it by hand"
STATUS="running off" BUSY=99 STUCK=yes check "a firewall that never comes free fails a green check" 1 "delete it by hand"
