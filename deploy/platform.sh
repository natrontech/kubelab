#!/usr/bin/env bash
# Platform node lifecycle (ADR 0002). Built for agents: every command is
# idempotent, asks nothing and ends with one summary line.
#   up     ENV        server, firewalls, SSH key; cloud-init installs k3s
#   deploy ENV        dev: build images on the node from this tree. Apply,
#                     wait, smoke test, roll back the apps on failure.
#   smoke  ENV        the smoke checks of a deploy alone: read-only, changes nothing
#   test   ENV [EX]   one exercise in a real learner VM, then a lab that is
#                     saved and restored (costs VM hours; dev skips the save,
#                     it has no object storage)
#   upgrade ENV       OS packages, k3s to the version in cloud-init.yaml, a
#                     reboot if the kernel asks for one, smoke test
#   down   ENV        delete the node, its learner VMs and firewalls (dev only)
#   ssh    ENV [cmd]  a shell or one command on the node
#   mail   ENV        Mailpit on http://localhost:8025 until Ctrl-C (dev)
#   metrics ENV [app] Prometheus metrics of orchestrator (default) or gateway, once
#   logs   ENV        the log search on http://localhost:9428/select/vmui/ until Ctrl-C (ADR 0024)
# ENV dev: everything in the hcloud context "kubelab", names on sslip.io.
# The dev node runs unreviewed builds, so dev and prod never share a project.
# ENV prod: node in "kubelab-platform", learner VMs in "kubelab-labs", a
# release (VERSION=26.12.1) with its snapshot (HCLOUD_IMAGE), and CONFIRM=prod
# after the owner's OK.
# Secrets never reach the repo or the output: dev generates its own on the
# node; prod expects the sops-managed Secrets (docs/runbooks/platform.md).
set -euo pipefail
# hcloud prefers HCLOUD_TOKEN over the context's token: an exported prod token
# would send "up dev" to the prod project. Contexts alone pick the project here.
unset HCLOUD_TOKEN
cd "$(dirname "$0")/.."
cmd=${1:-} env=${2:-}
case $env in
dev)
	ctx=${HCLOUD_CONTEXT:-kubelab} lab_ctx=$ctx
	# An exported prod context must not turn "down dev" into a delete in prod.
	case $ctx in kubelab-platform | kubelab-labs | "${HCLOUD_LAB_CONTEXT:-kubelab-labs}") echo "dev must not use a prod project ($ctx)" >&2; exit 2 ;; esac
	;;
prod)
	ctx=${HCLOUD_CONTEXT:-kubelab-platform} lab_ctx=${HCLOUD_LAB_CONTEXT:-kubelab-labs}
	# metrics only reads. A root shell on the node can change anything.
	[ "$cmd" = metrics ] || [ "${CONFIRM:-}" = prod ] || { echo "prod: set CONFIRM=prod, and only with the owner's OK" >&2; exit 2; }
	for c in "$ctx" "$lab_ctx"; do
		[ "$c" != "${HCLOUD_DEV_CONTEXT:-kubelab}" ] || { echo "prod must not use the dev project ($c)" >&2; exit 2; }
	done
	;;
*) echo "usage: $0 up|deploy|test|upgrade|down|ssh|mail|metrics|logs dev|prod" >&2; exit 2 ;;
esac
name=kubelab-$env owner=kubelab-$env
key=$HOME/.ssh/$name
hc() { hcloud --context "$ctx" "$@"; }
lab() { hcloud --context "$lab_ctx" "$@"; }
quiet() { "$@" >/dev/null 2>&1; }
# addresses() sets node once: a deploy asks the provider for the address once, not per command.
ip4() { echo "${node:-$(hc server ip "$name")}"; }
# One connection for the run (a deploy sends some 80 commands): a check fails
# on the app, not on a handshake. Tunnels opt out with ControlPath=none BEFORE
# these options (ssh keeps the first value): a forward on the shared connection
# would outlive the command by ControlPersist.
sshopts=(-i "$key" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$key.known_hosts" -o ConnectTimeout=10 -o ServerAliveInterval=30
	-o ControlMaster=auto -o ControlPath="$HOME/.ssh/kl-%C" -o ControlPersist=60)
r() { ssh "${sshopts[@]}" root@"$(ip4)" "$@"; }
k() { r k3s kubectl "$@"; }
# refused for the codes Traefik answers a guarded route with, else the code. A
# function: bash 3.2 (macOS) ends $( ) at the first ")" of a case pattern.
refused() { case $1 in 401 | 403 | 404) echo refused ;; *) echo "$1" ;; esac; }
# open or blocked: can the web pod fetch $1? Single quotes for the node's shell.
reach() { k -n kubelab exec deploy/kubelab-web -c web -- node -e "'fetch(\"$1\", { signal: AbortSignal.timeout(3000) }).then(() => console.log(\"open\"), () => console.log(\"blocked\"))'"; }

# The node's addresses, from cloud-init: IPV4, GATEWAY6, EGRESS6.
addresses() {
	node=$(hc server ip "$name")
	eval "$(r cat /root/kubelab-addresses | grep -E '^(IPV4|GATEWAY6|EGRESS6)=[0-9a-f.:]+$')"
	: "${IPV4:?} ${GATEWAY6:?} ${EGRESS6:?}"
	case $env in
	dev) host=$(echo "$IPV4" | tr . -).sslip.io plausible= ;;
	prod) host=kubelab.ch plausible=$host ;;
	esac
}

# Let's Encrypt issues 5 certificates per week for the same names, and Hetzner
# often hands the dev node the same IPv4 again. So dev keeps its certificates
# here across down and up, per host (sslip.io names, private keys of no value
# elsewhere).
certs() { echo "${XDG_CACHE_HOME:-$HOME/.cache}/kubelab/dev-tls-$host.json"; }
# Only the two TLS Secrets with their cert-manager annotations: the dev node
# runs unreviewed builds, so nothing else of its output comes back. Restore
# filters again, so a cache from an older version passes the same check.
tls_only() {
	jq -s '{apiVersion: "v1", kind: "List", items: [.[] | if .kind == "List" then .items[] else . end |
		select(.type == "kubernetes.io/tls" and (.data["tls.crt"] // "" | length > 0) and (.data["tls.key"] // "" | length > 0)) |
		select([.metadata.namespace, .metadata.name] | IN(["kubelab", "kubelab-tls"], ["kubelab-egress", "kubelab-mirror-tls"])) |
		{apiVersion: "v1", kind: "Secret", type, data: {"tls.crt": .data["tls.crt"], "tls.key": .data["tls.key"]},
		 metadata: {name: .metadata.name, namespace: .metadata.namespace,
		   annotations: (.metadata.annotations // {} | with_entries(select(.key | startswith("cert-manager.io/"))))}}]}'
}
save_certs() {
	local f n
	f=$(certs)
	mkdir -p "$(dirname "$f")"
	{ k -n kubelab get secret kubelab-tls -o json || true; k -n kubelab-egress get secret kubelab-mirror-tls -o json || true; } 2>/dev/null |
		tls_only | (umask 077 && cat >"$f.tmp")
	n=$(jq '.items | length' "$f.tmp" 2>/dev/null)
	# Never replace a good cache with nothing (a down after a failed deploy).
	if [ "${n:-0}" -gt 0 ]; then mv "$f.tmp" "$f" && echo "saved $n certificates for $host"; else rm -f "$f.tmp"; fi
}
restore_certs() {
	[ -f "$(certs)" ] || return 0
	echo "== certificates for $host from $(certs)"
	r 'for n in kubelab kubelab-egress; do k3s kubectl get ns $n >/dev/null 2>&1 || k3s kubectl create ns $n >/dev/null; done'
	# create, not apply: a newer certificate on the node wins.
	tls_only <"$(certs)" | r k3s kubectl create -f - >/dev/null 2>&1 || true
}

# The token of an hcloud context, for the orchestrator's Secret. Read from
# the CLI's config, never printed.
token() {
	awk -v c="$1" -F'"' '/^\[\[contexts\]\]/ { n = "" } /^ *name *=/ { n = $2 } n == c && /^ *token *=/ { print $2; exit }' \
		"${HCLOUD_CONFIG:-$HOME/.config/hcloud/cli.toml}"
}

up() {
	[ -f "$key" ] || ssh-keygen -q -t ed25519 -N '' -C "$name" -f "$key"
	quiet hc ssh-key describe "$name" || hc ssh-key create --name "$name" --public-key-from-file "$key.pub" >/dev/null
	quiet hc firewall describe "$name" || hc firewall create --name "$name" --rules-file deploy/platform/firewall.json >/dev/null
	# Rules are written by the orchestrator at start (ADR 0004).
	quiet lab firewall describe "$name-labs" || lab firewall create --name "$name-labs" --label "kubelab/lab-firewall=$owner" >/dev/null
	quiet hc server describe "$name" ||
		hc server create --name "$name" --type "${TYPE:-cpx32}" --image ubuntu-24.04 --location "${LOCATION:-fsn1}" \
			--ssh-key "$name" --firewall "$name" ${PRIMARY_IPV4:+--primary-ipv4 "$PRIMARY_IPV4"} --user-data-from-file deploy/platform/cloud-init.yaml >/dev/null
	for _ in $(seq 60); do quiet r true && break; sleep 5; done
	r cloud-init status --wait >/dev/null || { r tail -40 /var/log/cloud-init-output.log; exit 1; }
	addresses
	echo "up: $name at $IPV4, gateway $GATEWAY6, egress $EGRESS6, https://$host"
}

deploy() {
	addresses
	local fw image tag meter
	fw=$(lab firewall describe "$name-labs" -o json | jq -r .id)
	if [ "$env" = dev ]; then
		image=${HCLOUD_IMAGE:-$(lab image list -t snapshot -l kubelab/image=env -o json | jq -r 'sort_by(.created) | last | .id // empty')}
		tag=dev-$(git rev-parse --short HEAD)-$(date +%s)
		meter=$tag
	else
		: "${VERSION:?prod deploys a release: VERSION=26.12.1}" "${HCLOUD_IMAGE:?prod pins the release snapshot: HCLOUD_IMAGE=<id>}"
		# Only a release tag: no latest, no month tag, nothing that breaks the sed below.
		[[ $VERSION =~ ^[0-9]{2}\.([1-9]|1[0-2])\.[0-9]+$ ]] || { echo "VERSION must be a release like 26.12.1" >&2; exit 2; }
		image=$HCLOUD_IMAGE
		tag=$VERSION
		# The meter restarts the egress pod and every lab's egress with it: run
		# it from the release that last changed it, its modules or its image,
		# not from each release.
		git rev-parse -q --verify "refs/tags/$VERSION" >/dev/null || { echo "no tag $VERSION here: git fetch --tags" >&2; exit 1; }
		# The manifests come from this checkout, the images from the tag: one release, not two.
		# ALLOW_TREE=1 is for a fix of deploy/ on top of the tag, with the owner's OK.
		# The tag as origin has it (the peeled commit is the last line): the images were built from that one.
		if [ "$(git ls-remote origin "refs/tags/$VERSION" "refs/tags/$VERSION^{}" | tail -1 | cut -f1)" != "$(git rev-parse HEAD)" ] || [ -n "$(git status --porcelain -- deploy)" ]; then
			[ "${ALLOW_TREE:-}" = 1 ] || { echo "this checkout is not the release $VERSION: git switch --detach $VERSION" >&2; exit 1; }
			echo "ALLOW_TREE: manifests from $(git rev-parse --short HEAD)$([ -z "$(git status --porcelain -- deploy)" ] || echo ' plus uncommitted changes in deploy/'), images from $VERSION"
		fi
		meter=$(git tag --contains "$(git log -1 --format=%H "refs/tags/$VERSION" -- services/lab/internal/meter services/lab/go.mod services/lab/go.sum services/lab/Dockerfile ':!*_test.go')" --sort=version:refname |
			grep -xE '[0-9]{2}\.([1-9]|1[0-2])\.[0-9]+' | head -1 || true)
		[ -n "$meter" ] || { echo "no release holds the meter of $VERSION" >&2; exit 1; }
		# This checkout's egress.yaml runs the meter: an older release has none.
		git cat-file -e "refs/tags/$meter:services/lab/internal/meter/meter.go" 2>/dev/null ||
			{ echo "$VERSION predates the meter: deploy it from a checkout of $VERSION" >&2; exit 1; }
		# The agent in the snapshot must match the release: checks and file ops change with it.
		built=$(lab image describe "$image" -o json | jq -r '.labels["kubelab/version"] // empty')
		[ "$built" = "$VERSION" ] || { echo "snapshot $image is for '$built', not $VERSION: make snapshot VERSION=$VERSION" >&2; exit 1; }
		# The node pulls without credentials. Check before the apply, not in ImagePullBackOff after it.
		local n t
		for n in web:$VERSION lab:$VERSION lab:$meter; do
			t=$(curl -sS "https://ghcr.io/token?scope=repository:natrontech/kubelab-${n%:*}:pull" | jq -r .token)
			curl -fsS -o /dev/null -H "Authorization: Bearer $t" \
				-H 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json' \
				"https://ghcr.io/v2/natrontech/kubelab-${n%:*}/manifests/${n#*:}" 2>/dev/null ||
				{ echo "ghcr.io/natrontech/kubelab-$n is not pullable without a login: wait for the Release workflow, then make the package public" >&2; exit 1; }
		done
	fi
	[ -n "$image" ] || { echo "no learner snapshot in context $lab_ctx: make snapshot" >&2; exit 1; }

	# Dev only: warm pool size, off by default (MIN_POOL=small=1 to test pooling).
	pool=${MIN_POOL:-small=0}
	[[ $pool =~ ^[a-z]+=[0-9]+(,[a-z]+=[0-9]+)*$ ]] || { echo "MIN_POOL must look like small=1" >&2; exit 2; }
	# Dev only: learner VM cap, 2 by default.
	max=${MAX_VMS:-2}
	[[ $max =~ ^[1-8]$ ]] || { echo "MAX_VMS must be 1 to 8" >&2; exit 2; }
	out=$(mktemp)
	trap 'rm -f "$out" "$out.log" "$out.cm"' EXIT
	kustomize build "deploy/$( [ "$env" = dev ] && echo dev || echo platform )" |
		sed -e "s/@HOST@/$host/g" -e "s/@IPV4@/$IPV4/g" -e "s/@GATEWAY6@/$GATEWAY6/g" -e "s/@EGRESS6@/$EGRESS6/g" \
			-e "s/@HCLOUD_IMAGE@/$image/g" -e "s/@HCLOUD_FIREWALL@/$fw/g" -e "s/TAG-PLACEHOLDER/$tag/g" -e "s/METER-TAG/$meter/g" -e "s/@MIN_POOL@/$pool/g" -e "s/@MAX_VMS@/$max/g" -e "s/@PLAUSIBLE@/$plausible/g" >"$out"
	if grep -nE '@[A-Z0-9_]+@|TAG-PLACEHOLDER|METER-TAG' "$out"; then echo "unfilled placeholders" >&2; exit 1; fi

	if [ "$env" = dev ]; then
		echo "== build $tag on the node"
		# Tracked and new files only, never .env files or keys: nothing else leaves this machine.
		# Into a fresh directory, hard-linked to the last one: rsync into the old one only
		# adds and updates, and a file deleted here stayed in the node's build and broke it.
		r 'rm -rf /root/kubelab.new'
		git ls-files -co --exclude-standard | grep -vE '^\.claude/|(^|/)\.env|\.(pem|key)$' | while read -r f; do [ -e "$f" ] && echo "$f"; done |
			rsync -az --files-from=- --link-dest=/root/kubelab -e "ssh ${sshopts[*]}" ./ root@"$(ip4)":/root/kubelab.new/
		r 'rm -rf /root/kubelab && mv /root/kubelab.new /root/kubelab'
		r "set -e
			if ! command -v docker >/dev/null; then
				apt-get update -q >/dev/null && DEBIAN_FRONTEND=noninteractive apt-get install -yq docker.io docker-buildx >/dev/null
				# Builds use the host network; Docker leaves k3s's iptables alone.
				echo '{\"iptables\": false, \"ip6tables\": false, \"bridge\": \"none\"}' >/etc/docker/daemon.json
				systemctl restart docker
			fi
			cd /root/kubelab
			docker build -q --network host -f apps/web/Dockerfile -t kubelab-web:$tag . >/dev/null
			docker build -q --network host -f services/lab/Dockerfile -t kubelab-lab:$tag . >/dev/null
			docker save kubelab-web:$tag kubelab-lab:$tag | k3s ctr images import - >/dev/null"
	fi

	# ADR 0024, on dev until the owner's yes for production: the Kubernetes audit
	# log and Traefik's access log. Before the apply, so a k3s that does not come
	# back stops the deploy with nothing applied.
	if [ "$env" = dev ]; then
		echo "== node settings"
		r sh -s <deploy/logs/node.sh
	fi
	[ "$env" = dev ] && restore_certs
	# Prod checks its Secrets before the first apply: the ScheduledBackup fires its
	# immediate backup once, and without credentials that backup fails for good.
	[ "$env" = dev ] || quiet k -n kubelab get secret kubelab-web kubelab-gateway kubelab-orchestrator kubelab-backup-s3 ||
		{ echo "Secrets missing: create namespace kubelab and apply them from sops first (docs/runbooks/platform.md, Secrets)" >&2; exit 1; }
	# What a rollback puts back: the settings (the snapshot id among them) and the
	# apps this apply changes. Empty on the first deploy.
	# A read that fails stops the deploy here: without it a rollback could not tell
	# what to put back. A list and --ignore-not-found answer "nothing yet" with success.
	local before d
	revs() { k -n kubelab get deploy -o "jsonpath='{range .items[*]}{.metadata.name}={.metadata.annotations.deployment\.kubernetes\.io/revision} {end}'"; }
	before=$(revs) || { echo "cannot read the apps' revisions: nothing applied" >&2; exit 1; }
	k -n kubelab get configmap kubelab-config -o json --ignore-not-found |
		jq 'del(.metadata.resourceVersion, .metadata.uid, .metadata.creationTimestamp, .metadata.managedFields)' >"$out.cm" ||
		{ echo "cannot read kubelab-config: nothing applied" >&2; exit 1; }
	rollback() {
		echo "== failed: rolling back the apps"
		k -n kubelab get pods || true
		# The egress pod waits for the mirror certificate; say which step stalls.
		k -n kubelab-egress get pods,certificates,challenges -o wide 2>/dev/null || true
		k -n kubelab-egress get events --sort-by=.lastTimestamp 2>/dev/null | tail -15 || true
		k -n kubelab logs deploy/kubelab-orchestrator --tail=30 || true
		# Settings first: the orchestrator reads the snapshot id at start. Then only the
		# apps whose revision moved: undo on an unchanged one would take it back a release.
		local now settings='none saved (first deploy)'
		[ ! -s "$out.cm" ] || { r k3s kubectl replace -f - <"$out.cm" >/dev/null && settings=restored || settings='NOT RESTORED, kubelab-config keeps the new values'; }
		# No answer from the node: try all three, as a rollback did before, rather than none.
		now=$(revs 2>/dev/null) && [ -n "$now" ] || now='kubelab-web=? kubelab-gateway=? kubelab-orchestrator=?'
		for d in $now; do
			case ${d%%=*} in kubelab-web | kubelab-gateway | kubelab-orchestrator) ;; *) continue ;; esac
			case " $before " in
			*" $d "*) echo "kept     ${d%%=*}: this deploy did not change it" ;;
			*) k -n kubelab rollout undo "deploy/${d%%=*}" >/dev/null 2>&1 && echo "undone   ${d%%=*}" || echo "NOT UNDONE ${d%%=*}: look at it by hand" ;;
			esac
		done
		echo "rollback: settings $settings. Migrations, policies, routes and the egress pod stay as applied (docs/runbooks/platform.md)"
		exit 1
	}
	echo "== apply (CRD-backed objects retry until their add-ons are installed)"
	local i
	for i in $(seq 30); do
		r k3s kubectl apply -f - <"$out" >"$out.log" 2>&1 && break
		[ "$i" = 30 ] && { tail -20 "$out.log"; rollback; }
		sleep 10
	done

	if ! quiet k -n kubelab get secret kubelab-web kubelab-gateway kubelab-orchestrator; then
		[ "$env" = dev ] || { echo "Secrets missing: apply them from sops first (docs/runbooks/platform.md)" >&2; exit 1; }
		echo "== dev secrets"
		# One manifest on stdin: no secret on a command line, all three or none.
		local internal terminal meter
		internal=$(openssl rand -hex 32) terminal=$(openssl rand -hex 32) meter=$(openssl rand -hex 32)
		# Server-side apply: no plaintext copy in a last-applied annotation.
		k apply --server-side -f - >/dev/null <<EOF
apiVersion: v1
kind: Secret
metadata: { name: kubelab-web, namespace: kubelab }
stringData:
  BETTER_AUTH_SECRET: $(openssl rand -hex 32)
  NEWSLETTER_SECRET: $(openssl rand -hex 32)
  LAB_INTERNAL_TOKEN: $internal
  LAB_TERMINAL_SECRET: $terminal
  ALTCHA_HMAC_KEY: $(openssl rand -hex 32)
  SMTP_URL: smtp://mailpit:1025
  MAIL_FROM: 'KubeLab Dev <dev@kubelab.test>'
---
apiVersion: v1
kind: Secret
metadata: { name: kubelab-gateway, namespace: kubelab }
stringData:
  LAB_INTERNAL_TOKEN: $internal
  LAB_TERMINAL_SECRET: $terminal
---
apiVersion: v1
kind: Secret
metadata: { name: kubelab-orchestrator, namespace: kubelab }
stringData:
  LAB_INTERNAL_TOKEN: $internal
  LAB_METER_TOKEN: $meter
  HCLOUD_TOKEN: '$(token "$lab_ctx")'
---
apiVersion: v1
kind: Secret
metadata: { name: kubelab-meter, namespace: kubelab-egress }
stringData:
  LAB_METER_TOKEN: $meter
EOF
		# Pods that started before their Secrets existed pick them up on restart.
		k -n kubelab rollout restart deploy/kubelab-web deploy/kubelab-gateway deploy/kubelab-orchestrator >/dev/null
		k -n kubelab-egress rollout restart deploy/kubelab-egress >/dev/null
	fi
	echo "== wait"
	local ok=1
	k -n kubelab wait cluster.postgresql.cnpg.io/kubelab-db --for=condition=Ready --timeout=600s >/dev/null || ok=0
	for d in kubelab/kubelab-web kubelab/kubelab-gateway kubelab/kubelab-orchestrator kubelab-egress/kubelab-egress $([ "$env" = dev ] && echo kubelab/mailpit); do
		k -n "${d%/*}" rollout status "deploy/${d#*/}" --timeout=300s >/dev/null || { echo "not ready: $d"; ok=0; }
	done
	k -n kubelab-node rollout status ds/node-exporter --timeout=120s >/dev/null || { echo "not ready: kubelab-node/node-exporter"; ok=0; }
	# Logs never fail a deploy: the smoke test warns when no line arrives.
	[ "$env" != dev ] || k -n kubelab-logs rollout status deploy/victorialogs ds/vector --timeout=120s >/dev/null || echo "not ready: kubelab-logs (the release goes on without log search)"
	local again=''
	if [ $ok = 1 ] && ! smoke; then
		echo "== a check failed: all of them once more in 20 s, one miss can be the network"
		again=', a check failed in the first smoke run and passed in the second: see above'
		sleep 20
		smoke || ok=0
	fi
	[ $ok = 1 ] || rollback
	echo "deploy: $tag on https://$host (gateway.$host, mirror.$host)${warned:+, $warned WARN above: look at it today}$again"
}

smoke() {
	echo "== smoke"
	local fail=0
	check() { # what, expected, actual
		if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: got '$3', want '$2'"; fail=1; fi
	}
	warned=''
	warn() { # the same, reported only: never a reason to roll back
		if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "WARN $1: got '$3', want '$2'"; warned=$((${warned:-0} + 1)); fi
	}
	# Certificates can take a minute after the first deploy.
	for _ in $(seq 18); do quiet curl -fsS "https://$host/healthz" && break; sleep 10; done
	check "web over IPv4 with a valid certificate" 200 "$(curl -s -o /dev/null -w '%{http_code}' "https://$host/healthz")"
	# /healthz is a constant: a release whose pages fail or that cannot reach Postgres passed it.
	check "the landing page answers" 200 "$(curl -s -m 15 -o /dev/null -w '%{http_code}' "https://$host/")"
	check "the web app reaches its database" 200 "$(curl -s -m 15 -o /dev/null -w '%{http_code}' "https://$host/healthz?db")"
	check "web pages are compressed" gzip "$(curl -s -o /dev/null -D - -H 'accept-encoding: gzip' "https://$host/" | tr -d '\r' | sed -n 's/^content-encoding: //Ip')"
	check "plain HTTP redirects to HTTPS" "https://$host/" "$(curl -s -o /dev/null -w '%{redirect_url}' "http://$host/")"
	check "gateway health" 200 "$(curl -s -o /dev/null -w '%{http_code}' "https://gateway.$host/healthz")"
	check "gateway /internal stays inside" 404 "$(curl -s -o /dev/null -w '%{http_code}' "https://gateway.$host/internal/agents")"
	check "gateway /metrics stays inside" 404 "$(curl -s -o /dev/null -w '%{http_code}' "https://gateway.$host/metrics")"
	# ADR 0020: the scrape route answers only the owner's Prometheus, with its password
	# (404 until kubelab-ops supplies both), and only Traefik reaches the metrics ports.
	local path h code v4 v6 app port allow
	for path in orchestrator gateway postgres node; do
		for h in "" "X-Forwarded-For: 127.0.0.1"; do
			code=$(curl -s -o /dev/null -w '%{http_code}' ${h:+-H "$h" -H "X-Real-Ip: 127.0.0.1"} "https://gateway.$host/scrape/$path")
			check "scrape/$path refuses without the scraper's address and password${h:+, also with a forged X-Forwarded-For}" refused "$(refused "$code")"
		done
	done
	allow=$(k -n kubelab get middleware.traefik.io scrape-from -o json 2>/dev/null || echo '{"absent":true}')
	check "scrape allowlist is absent or checks the remote address against narrow ranges" ok "$(jq -r 'if .absent then "ok" elif (.spec|keys)==["ipAllowList"] and .spec.ipAllowList.ipStrategy==null and all(.spec.ipAllowList.sourceRange[]; (endswith("/0") or startswith("10.") or startswith("fd")) | not) then "ok" else "wrong" end' <<<"$allow")"
	check "the web pod reaches the gateway (control)" open "$(reach "http://kubelab-gateway:8081/healthz")"
	for app in orchestrator:9090 gateway:9091; do
		port=${app#*:} app=${app%:*}
		read -r v4 v6 _ <<<"$(k -n kubelab get pod -l "app.kubernetes.io/name=kubelab-$app" -o "jsonpath='{.items[0].status.podIPs[*].ip}'")"
		check "a pod cannot read the $app's metrics over IPv4" blocked "$(reach "http://$v4:$port/metrics")"
		check "a pod cannot read the $app's metrics over IPv6" blocked "$([ -n "$v6" ] && reach "http://[$v6]:$port/metrics" || echo "no IPv6 address")"
	done
	check "node exporter answers on the node" 200 "$(r curl -s -o /dev/null -w '%{http_code}' "http://$IPV4:9100/metrics")"
	check "nc reaches the node's HTTPS port (control)" open "$(nc -z -w 3 "$IPV4" 443 >/dev/null 2>&1 && echo open || echo blocked)"
	check "node exporter is closed from outside" blocked "$(nc -z -w 3 "$IPV4" 9100 >/dev/null 2>&1 && echo open || echo blocked)"
	check "resolver answers allowlisted names with the egress address" "$EGRESS6" "$(r dig +short +time=3 "@$EGRESS6" github.com AAAA)"
	check "resolver refuses other names" NXDOMAIN "$(r dig +time=3 "@$EGRESS6" example.com | sed -n 's/.*status: \([A-Z]*\).*/\1/p')"
	for _ in $(seq 12); do quiet r curl -fsS --resolve "mirror.$host:443:[$EGRESS6]" "https://mirror.$host/v2/" && break; sleep 10; done
	check "mirror on the egress address with a valid certificate" 200 \
		"$(r curl -s -o /dev/null -w '%{http_code}' --resolve "mirror.$host:443:[$EGRESS6]" "https://mirror.$host/v2/")"
	check "egress set sync runs" active "$(r systemctl is-active kubelab-egress-sync)"
	check "orchestrator wrote the learner firewall's five rules" 5 "$(lab firewall describe "$name-labs" -o json | jq '.rules | length')"
	# The NetworkPolicy keeps the proxy off the node and the cluster.
	local e="k -n kubelab-egress exec deploy/kubelab-egress -c proxy --"
	check "proxy reaches public addresses (control for the two below)" open "$($e nc -z -w 3 9.9.9.9 53 >/dev/null 2>&1 && echo open || echo blocked)"
	check "proxy cannot reach the node's Kubernetes API" blocked "$($e nc -z -w 3 "$IPV4" 6443 >/dev/null 2>&1 && echo open || echo blocked)"
	check "proxy cannot reach a cluster pod over IPv4" blocked "$($e nc -z -w 3 "$(k -n kubelab get pod kubelab-db-1 -o jsonpath='{.status.podIP}')" 5432 >/dev/null 2>&1 && echo open || echo blocked)"
	# k3s does not enforce the pod's IPv6 rules, so nginx must not resolve AAAA.
	check "proxy resolves upstreams over IPv4 only" 2 "$($e grep -c 'ipv6=off' /run/egress/nginx.conf)"
	# ADR 0024, on dev until the owner's yes for production: the log store has no
	# login. Only the collector, the orchestrator and the node reach it. A store
	# without an address and missing lines only warn: a broken log pipeline must
	# not revert a good release.
	if [ "$env" = dev ]; then
		read -r v4 v6 _ <<<"$(k -n kubelab-logs get pod -l app.kubernetes.io/name=victorialogs -o "jsonpath='{.items[0].status.podIPs[*].ip}'" 2>/dev/null)"
		warn "the log store has a pod address" yes "$([ -n "$v4" ] && echo yes || echo no)"
	fi
	if [ "$env" = dev ] && [ -n "$v4" ]; then
		check "a pod cannot read the log store over IPv4" blocked "$(reach "http://$v4:9428/health")"
		[ -z "$v6" ] || check "a pod cannot read the log store over IPv6" blocked "$(reach "http://[$v6]:9428/health")"
		arrived() { r "curl -s -m 5 http://$v4:9428/select/logsql/stats_query --data-urlencode 'query=_time:5m source:$1 | stats count() n'" | jq -r '(.data.result[0].value[1] // "0" | tonumber) > 0' 2>/dev/null; }
		for app in pod access journal audit; do
			for _ in $(seq 6); do [ "$(arrived $app)" = true ] && break; sleep 5; done
			warn "log lines of the last 5 minutes are searchable: $app" true "$(arrived $app)"
		done
	fi
	if [ "$env" = prod ]; then
		# A wrong or rotated storage key fails archiving while Postgres stays Ready. Backups
		# warn only: a failed nightly backup must not revert a good release, nor a rollback
		# during an incident. A WARN needs a look the same day.
		archiving() { k -n kubelab get cluster kubelab-db -o json | jq -r '.status.conditions[]? | select(.type == "ContinuousArchiving") | .status'; }
		backed() { k -n kubelab get backup -o json | jq -r '[.items[] | select(.status.phase == "completed"
			and (.status.stoppedAt | fromdateiso8601) > now - 26 * 3600)] | length > 0'; }
		busy() { k -n kubelab get backup -o json | jq -r '[.items[] | select(.status.phase // "pending" | IN("pending", "started", "running"))] | length > 0'; }
		# CNPG sets the condition after the first WAL archive; the first deploy starts a backup.
		# After a minute, stop waiting once no backup is on its way (a failed nightly one).
		for i in $(seq 15); do
			[ "$(archiving)" = True ] && [ "$(backed)" = true ] && break
			[ "$i" -gt 3 ] && [ "$(busy)" = false ] && break
			sleep 20
		done
		warn "Postgres archives WAL" True "$(archiving)"
		warn "a base backup completed in the last 26 hours" true "$(backed)"
	fi
	# Rehearse the rollback on dev: FAIL_SMOKE=1 make deploy ENV=dev
	[ "$env" != dev ] || [ -z "${FAIL_SMOKE:-}" ] || check "FAIL_SMOKE is unset" unset set
	return $fail
}

# One exercise end to end in a real learner VM, through tunnels to the
# node's Postgres and the gateway's internal API. Then a lab of a test user
# is saved, restored in a second lab and removed (scripts/save-test.ts).
labtest() {
	local pg gw s3 uri internal port=$((20000 + RANDOM % 10000))
	pg=$(k -n kubelab get svc kubelab-db-rw -o jsonpath='{.spec.clusterIP}')
	gw=$(k -n kubelab get svc kubelab-gateway -o jsonpath='{.spec.clusterIP}')
	s3=$(k -n kubelab get configmap kubelab-config -o jsonpath='{.data.S3_ENDPOINT}')
	uri=$(k -n kubelab get secret kubelab-db-app -o jsonpath='{.data.uri}' | base64 -d | sed "s#@[^/]*/#@127.0.0.1:$port/#")
	internal=$(k -n kubelab get secret kubelab-gateway -o jsonpath='{.data.LAB_INTERNAL_TOKEN}' | base64 -d)
	ssh -o ControlPath=none "${sshopts[@]}" -o ExitOnForwardFailure=yes -N -L "$port:$pg:5432" -L "$((port + 1)):$gw:8081" root@"$(ip4)" &
	tunnel=$!
	trap 'kill $tunnel 2>/dev/null' EXIT
	for _ in $(seq 30); do nc -z 127.0.0.1 "$port" 2>/dev/null && nc -z 127.0.0.1 "$((port + 1))" 2>/dev/null && break; sleep 1; done
	# A subshell: the secrets stay out of this script's own environment.
	(
		export DATABASE_URL=$uri LAB_GATEWAY_API=http://127.0.0.1:$((port + 1)) LAB_INTERNAL_TOKEN=$internal
		pnpm --filter web exec node scripts/content-test.ts "${1:-kubernetes-basics/introduction/get-kubectl-version}"
		echo "test: passed in a real learner VM"
		# The dev overlay has no object storage (deploy/dev): nothing can be saved there.
		if [ "$env" = dev ] && [ -z "$s3" ]; then
			echo "test: save and restore skipped, this dev node has no object storage"
		else
			# node is this shell's own child: on Ctrl-C the shell waits until node has cleaned up,
			# and only then does the EXIT trap close the tunnel that the cleanup needs.
			(cd apps/web && exec node scripts/save-test.ts)
			echo "test: a lab saved and restored in a real learner VM"
		fi
	)
}

# unattended-upgrades installs security patches daily. This adds the other
# packages, k3s and the reboot they need. Learner VMs keep running; their
# terminals reconnect once the gateway is back. Window and order (dev
# first): docs/runbooks/maintenance.md.
upgrade() {
	local want have d
	want=$(sed -nE 's/.*INSTALL_K3S_VERSION=([^ ]+).*/\1/p' deploy/platform/cloud-init.yaml)
	sum=$(sed -nE 's/^ *k3s_sha256=([^ ]+)$/\1/p' deploy/platform/cloud-init.yaml)
	# Both reach a root shell on the node, and agents edit those lines.
	[[ $want =~ ^v1\.[0-9]+\.[0-9]+\+k3s[0-9]+$ ]] || { echo "unexpected k3s version '$want' in cloud-init.yaml" >&2; exit 1; }
	[[ $sum =~ ^[0-9a-f]{64}$ ]] || { echo "unexpected k3s_sha256 '$sum' in cloud-init.yaml" >&2; exit 1; }
	[ "$(r uname -m)" = x86_64 ] || { echo "upgrade fetches the amd64 k3s binary" >&2; exit 1; }
	echo "== packages"
	# full-upgrade: plain upgrade holds back new kernel packages.
	r 'export DEBIAN_FRONTEND=noninteractive; apt-get update -q >/dev/null && apt-get -yq -o Dpkg::Options::=--force-confold full-upgrade >/dev/null'
	have=$(r k3s --version | awk 'NR == 1 { print $3 }')
	if [ "$have" != "$want" ]; then
		# Kubernetes moves one minor at a time and never back.
		d=$(($(echo "$want" | cut -d. -f2) - $(echo "$have" | cut -d. -f2)))
		[ "$(printf '%s\n' "$have" "$want" | sort -V | tail -1)" = "$want" ] && [ "$d" -le 1 ] ||
			{ echo "k3s $have -> $want: one minor up at a time, never down" >&2; exit 1; }
		echo "== k3s $have -> $want"
		# Only the binary: re-running the installer would drop the server flags.
		r sh -s "$want" "$sum" <<'EOF'
set -eu
u=https://github.com/k3s-io/k3s/releases/download/$(printf %s "$1" | sed 's/+/%2B/')
cd "$(mktemp -d)"
curl -sfLO "$u/k3s"
echo "$2  k3s" | sha256sum -c - >/dev/null
install -m 755 k3s /usr/local/bin/k3s
systemctl restart k3s
EOF
	fi
	if r test -f /var/run/reboot-required; then
		echo "== reboot"
		r systemctl reboot || true
		sleep 30
		for _ in $(seq 60); do quiet r true && break; sleep 5; done
	fi
	for _ in $(seq 60); do quiet k get --raw /readyz && break; sleep 5; done
	addresses
	smoke
	echo "upgrade: $name on k3s $want${warned:+, $warned WARN above: look at it today}$again"
}

down() {
	[ "$env" = dev ] || { echo "down only deletes dev" >&2; exit 2; }
	local ids
	# A subshell: addresses exits when cloud-init never wrote them, and down must go on.
	if quiet hc server describe "$name" && quiet r true; then (addresses && save_certs) || true; fi
	# The node first: its orchestrator could create a learner VM after the list.
	quiet hc server describe "$name" && hc server delete "$name" >/dev/null
	ids=$(lab server list -l "kubelab/managed-by=$owner" -o noheader -o columns=id)
	[ -z "$ids" ] || lab server delete $ids >/dev/null
	quiet hc firewall describe "$name" && hc firewall delete "$name" >/dev/null
	quiet lab firewall describe "$name-labs" && lab firewall delete "$name-labs" >/dev/null
	quiet hc ssh-key describe "$name" && hc ssh-key delete "$name" >/dev/null
	rm -f "$key.known_hosts"
	echo "down: $name, its learner VMs and firewalls deleted. Snapshots stay."
}

# /metrics listens on the pod's IPv4 (ADR 0020). Its NetworkPolicy admits
# Traefik and the node, so read it from the node.
metrics() {
	local app=${1:-orchestrator} port ip
	case $app in
	orchestrator) port=9090 ;;
	gateway) port=9091 ;;
	*) echo "usage: $0 metrics ENV [orchestrator|gateway]" >&2; exit 2 ;;
	esac
	ip=$(k -n kubelab get pod -l "app.kubernetes.io/name=kubelab-$app" -o jsonpath='{.items..status.podIP}' | cut -d' ' -f1)
	[ -n "$ip" ] || { echo "no kubelab-$app pod" >&2; exit 1; }
	r curl -fsS "http://$ip:$port/metrics"
}

case $cmd in
up) up ;;
deploy) deploy ;;
smoke) addresses; smoke ;; # the deploy's checks alone, read-only
test) labtest "${3:-}" ;;
upgrade) upgrade ;;
down) down ;;
ssh) shift 2; r "$@" ;;
# The Mailpit UI has no Service: port-forward it on the node, tunnel that here.
mail) echo "Mailpit: http://localhost:8025"; ssh -o ControlPath=none "${sshopts[@]}" -o ExitOnForwardFailure=yes -L 8025:127.0.0.1:18025 root@"$(ip4)" k3s kubectl -n kubelab port-forward deploy/mailpit 18025:8025 ;;
metrics) metrics "${3:-}" ;;
# The log store has no route and no login (ADR 0024): tunnel to its Service on the node.
logs) echo "Logs: http://localhost:9428/select/vmui/"; ssh -o ControlPath=none "${sshopts[@]}" -o ExitOnForwardFailure=yes -N -L "9428:$(k -n kubelab-logs get svc victorialogs -o jsonpath='{.spec.clusterIP}'):9428" root@"$(ip4)" ;;
*) echo "usage: $0 up|deploy|smoke|test|down|ssh|mail|metrics|logs dev|prod" >&2; exit 2 ;;
esac
