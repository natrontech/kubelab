#!/usr/bin/env bash
# boot-check.sh against a fake hcloud: no Hetzner, no waiting. A healthy
# snapshot never takes the red paths, so only this test keeps them working.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bin=$(mktemp -d)
trap 'rm -f "$bin"/*; rmdir "$bin"' EXIT
# The fake keeps the project's servers and firewalls in two files. STATUS is
# what describe answers, call by call, and the last word stays. CREATE=no and
# DELETE=no fail those calls.
cat >"$bin/hcloud" <<'FAKE'
#!/bin/sh
d=$(dirname "$0")
case "$1 $2" in
"server list" | "firewall list") cat "$d/$1" ;;
"firewall create") echo 6 >>"$d/firewall" ;;
# The guest script must parse, and the root password must not reach the output.
"server create") sh -n && [ "${CREATE:-}" != no ] && echo 7 >>"$d/server" && echo "Root password: hunter2" ;;
"server delete" | "firewall delete") [ "${DELETE:-}" != no ] && : >"$d/$1" ;;
"server describe")
	read -r now rest <"$d/status"
	echo "$now"
	[ -z "$rest" ] || echo "$rest" >"$d/status"
	;;
esac
FAKE
printf '#!/bin/sh\n' >"$bin/sleep"
chmod +x "$bin/hcloud" "$bin/sleep"

# check <name> <exit code> <text in the output>, with the fake's settings in the
# environment. LEFT=yes starts with a server and a firewall of a killed run.
check() {
	local rc=0 out
	echo "$STATUS" >"$bin/status"
	: >"$bin/server"
	: >"$bin/firewall"
	[ -z "${LEFT:-}" ] || { echo 4 >"$bin/server"; echo 5 >"$bin/firewall"; }
	out=$(HCLOUD_TOKEN=fake PATH=$bin:$PATH "$here/boot-check.sh" 42 2>&1) || rc=$?
	[ "$rc" = "$2" ] || { echo "FAIL $1: exit $rc, want $2: $out"; exit 1; }
	case $out in *"$3"*) ;; *) echo "FAIL $1: no '$3' in: $out"; exit 1 ;; esac
	case $out in *password*) echo "FAIL $1: the root password is in the output"; exit 1 ;; esac
	# Whatever happened, no server and no firewall is left.
	if [ -z "${DELETE:-}" ] && { [ -s "$bin/server" ] || [ -s "$bin/firewall" ]; }; then echo "FAIL $1: a server or firewall is left"; exit 1; fi
	echo "ok $1"
}
STATUS="running off" check "a server that runs and powers off passes" 0 "snapshot 42 boots"
STATUS="running off" LEFT=yes check "what a killed run left behind goes too" 0 "snapshot 42 boots"
STATUS=running check "a server that stays up fails" 1 "snapshot 42 does not boot: do not deploy it"
STATUS=off check "a server that never ran proves nothing" 1 "snapshot 42 is not proven to boot"
STATUS=off CREATE=no check "no server proves nothing" 1 "snapshot 42 is not proven to boot"
STATUS="running off" LEFT=yes DELETE=no check "a start with leftovers it cannot delete proves nothing" 1 "snapshot 42 is not proven to boot"
STATUS="running off" DELETE=no check "a server it cannot delete fails a green check" 1 "delete it by hand"
