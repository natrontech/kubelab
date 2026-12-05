#!/bin/sh
# Version pins Dependabot does not see (ADR 0008). Prints one line per pin
# that has a newer upstream release and exits 1 if there is any. The weekly
# maintenance run hands the lines to the agent, which bumps, tests and opens
# pull requests by the rules in docs/runbooks/maintenance.md.
# Needs gh; public release lists only.
set -eu
cd "$(dirname "$0")/.."
drift=0
# repo, tag prefix to strip, file, extended regex with one group for the version
while read -r repo prefix file regex; do
	# Joined into one line, so a pattern can span lines (chart, then version).
	have=$(tr '\n' ' ' <"$file" | sed -nE "s/.*$regex.*/\1/p")
	[ -n "$have" ] || { echo "$file: no version matches $regex"; drift=1; continue; }
	latest=$(gh api "repos/$repo/releases?per_page=100" \
		--jq ".[] | select(.draft or .prerelease | not) | .tag_name | select(startswith(\"$prefix\")) | ltrimstr(\"$prefix\")" |
		grep -vE -- '-(rc|alpha|beta)' | sort -V | tail -1)
	if [ "$have" != "$latest" ]; then
		echo "$file: $repo $prefix$have -> $prefix$latest"
		drift=1
	fi
done <<'EOF'
k3s-io/k3s             v                    deploy/platform/cloud-init.yaml  INSTALL_K3S_VERSION=v([^ ]+)
k3s-io/k3s             v                    images/env/install.sh            K3S_VERSION:-v([^}]+)
helm/helm              v                    images/env/install.sh            HELM_VERSION:-v([^}]+)
mikefarah/yq           v                    images/env/install.sh            YQ_VERSION:-v([^}]+)
cert-manager/cert-manager v                 deploy/platform/system.yaml      version: v([0-9.]+)
cloudnative-pg/charts  cloudnative-pg-v     deploy/platform/system.yaml      chart: cloudnative-pg[[:space:]]+version: ([0-9.]+)
cloudnative-pg/charts  plugin-barman-cloud-v deploy/platform/system.yaml     chart: plugin-barman-cloud[[:space:]]+version: ([0-9.]+)
grafana/k6             v                    Makefile                         k6:([0-9.]+)
EOF
exit $drift
