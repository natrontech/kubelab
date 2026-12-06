#!/bin/sh
# Version pins Dependabot does not see (ADR 0008). Prints one line per pin
# that has a newer upstream release and exits 1 if there is any. The weekly
# maintenance run hands the lines to the agent, which bumps, tests and opens
# pull requests by the rules in docs/runbooks/maintenance.md.
# Needs gh and curl; public releases and checksum files only.
set -eu
cd "$(dirname "$0")/.."
drift=0
put() { printf '%s\n' "$2" | grep -qxE '[0-9a-f]{64}' && echo "  $1=$2" || echo "  $1: no checksum found"; }
# The sha256 values a bump in file $2 to tag $3 needs, from the release's own
# checksum files. The agent copies them: it cannot download anything.
sums() {
	t=$(printf %s "$3" | sed 's/+/%2B/')
	k=https://github.com/k3s-io/k3s/releases/download/$t
	case $1:$2 in
	k3s-io/k3s:deploy/*)
		put k3s_sha256 "$(curl -fsSL "$k/sha256sum-amd64.txt" | awk '$2 == "k3s" {print $1}')"
		put k3s_install_sha256 "$(curl -fsSL "https://raw.githubusercontent.com/k3s-io/k3s/$t/install.sh" | sha256sum | cut -d' ' -f1)" ;;
	k3s-io/k3s:*) for a in amd64 arm64; do
		put "$a K3S_SHA256" "$(curl -fsSL "$k/sha256sum-$a.txt" | awk '$2 ~ /^k3s(-arm64)?$/ {print $1}')"; done ;;
	helm/helm:*) for a in amd64 arm64; do
		put "$a HELM_SHA256" "$(curl -fsSL "https://get.helm.sh/helm-$3-linux-$a.tar.gz.sha256sum" | cut -d' ' -f1)"; done ;;
	mikefarah/yq:*) for a in amd64 arm64; do
		put "$a YQ_SHA256" "$(curl -fsSL "https://github.com/mikefarah/yq/releases/download/$3/checksums-bsd" | sed -nE "s/^SHA256 \(yq_linux_$a\) = //p")"; done ;;
	esac
}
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
		sums "$repo" "$file" "$prefix$latest"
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
hetznercloud/packer-plugin-hcloud v        images/env/env.pkr.hcl           version[[:space:]]*=[[:space:]]*"= ([0-9.]+)"
EOF
exit $drift
