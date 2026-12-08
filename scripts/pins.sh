#!/bin/sh
# Version pins Dependabot does not see (ADR 0008). Prints one line per pin
# that has a newer upstream release and exits 1 if there is any. The weekly
# maintenance run hands the lines to the agent, which bumps, tests and opens
# pull requests by the rules in docs/runbooks/maintenance.md.
# Needs gh, curl, jq and gpg; public releases, checksum files and signatures only.
# A release counts once it is 7 days old: a hijacked release is usually
# found and pulled within days.
set -eu
cd "$(dirname "$0")/.."
drift=0
put() { printf '%s\n' "$2" | grep -qxE '[0-9a-f]{64}([0-9a-f]{64})?' && echo "  $1=$2" || echo "  $1: no checksum found"; }
# Falco publishes GPG signatures, no checksums. The key's fingerprint is the one
# in Falco's CHANGELOG and docs/setup/packages (rotated 2025-12). Prints the
# sha256 of the archive only if its signature is valid.
FALCO_KEY=478B2FBBC75F4237B731DA4365106822B35B1B1F
falco_sum() {
	g=$(mktemp -d) u=https://download.falco.org/packages/bin/$2/falco-$1-$2.tar.gz
	curl -fsSL -o "$g/f.tgz" "$u" && curl -fsSL -o "$g/f.asc" "$u.asc" &&
		curl -fsSL https://falco.org/repo/falcosecurity-B35B1B1F.asc | gpg --homedir "$g" --batch --quiet --import 2>/dev/null &&
		v=$(gpg --homedir "$g" --batch --status-fd 1 --verify "$g/f.asc" "$g/f.tgz" 2>/dev/null) &&
		printf '%s\n' "$v" | grep -q '^\[GNUPG:\] GOODSIG ' && printf '%s\n' "$v" | grep -q "VALIDSIG .*$FALCO_KEY" &&
		sha256sum "$g/f.tgz" | cut -d' ' -f1
	gpgconf --homedir "$g" --kill all 2>/dev/null; rm -rf "$g"
}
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
	aquasecurity/kube-bench:*) for a in amd64 arm64; do
		put "$a KUBE_BENCH_SHA256" "$(curl -fsSL "https://github.com/$1/releases/download/$3/kube-bench_${3#v}_checksums.txt" | awk -v f="kube-bench_${3#v}_linux_$a.tar.gz" '$2 == f {print $1}')"; done ;;
	aquasecurity/trivy:*) for a in 64bit ARM64; do
		put "$a TRIVY_SHA256" "$(curl -fsSL "https://github.com/$1/releases/download/$3/trivy_${3#v}_checksums.txt" | awk -v f="trivy_${3#v}_Linux-$a.tar.gz" '$2 == f {print $1}')"; done ;;
	controlplaneio/kubesec:*) for a in amd64 arm64; do
		put "$a KUBESEC_SHA256" "$(curl -fsSL "https://github.com/$1/releases/download/$3/kubesec_checksums.txt" | awk -v f="kubesec_linux_$a.tar.gz" '$2 == f {print $1}')"; done ;;
	kubernetes-sigs/bom:*) for a in amd64 arm64; do
		put "$a BOM_SHA256" "$(gh api "repos/$1/releases/tags/$3" --jq ".assets[] | select(.name == \"bom-$a-linux\") | .digest | ltrimstr(\"sha256:\")")"; done ;;
	falcosecurity/falco:*) for a in x86_64 aarch64; do
		put "$a FALCO_SHA256" "$(falco_sum "$3" $a)"; done ;;
	google/gvisor:*) for a in x86_64 aarch64; do
		put "$a GVISOR_SHA512" "$(curl -fsSL "https://storage.googleapis.com/gvisor/releases/release/${3#release-}/$a/gvisor.tar.bz2.sha512" | cut -d' ' -f1)"; done ;;
	esac
}
# repo, tag prefix to strip (- for none), file, extended regex with one group for the version
while read -r repo prefix file regex; do
	[ "$prefix" = - ] && prefix=
	# Joined into one line, so a pattern can span lines (chart, then version).
	have=$(tr '\n' ' ' <"$file" | sed -nE "s/.*$regex.*/\1/p")
	[ -n "$have" ] || { echo "$file: no version matches $regex"; drift=1; continue; }
	# An org with an IP allow list (aquasecurity) refuses the Actions token: ask anonymously then.
	json=$(gh api "repos/$repo/releases?per_page=100" 2>/dev/null) ||
		json=$(curl -fsSL "https://api.github.com/repos/$repo/releases?per_page=100") ||
		{ echo "$file: $repo releases not readable"; drift=1; continue; }
	latest=$(printf '%s' "$json" |
		jq -r ".[] | select(.draft or .prerelease | not) | select(.published_at < (now - 604800 | todate)) | .tag_name | select(startswith(\"$prefix\")) | ltrimstr(\"$prefix\")" |
		grep -vE -- '-(rc|alpha|beta)' | sort -V | tail -1)
	# Only an upgrade counts: a pin newer than the 7-day window is not drift.
	if [ "$have" != "$latest" ] && [ "$(printf '%s\n' "$have" "$latest" | sort -V | tail -1)" = "$latest" ]; then
		echo "$file: $repo $prefix$have -> $prefix$latest"
		sums "$repo" "$file" "$prefix$latest"
		drift=1
	fi
done <<'EOF'
k3s-io/k3s             v                    deploy/platform/cloud-init.yaml  INSTALL_K3S_VERSION=v([^ ]+)
k3s-io/k3s             v                    images/env/install.sh            K3S_VERSION:-v([^}]+)
helm/helm              v                    images/env/install.sh            HELM_VERSION:-v([^}]+)
mikefarah/yq           v                    images/env/install.sh            YQ_VERSION:-v([^}]+)
aquasecurity/kube-bench v                   images/env/install.sh            KUBE_BENCH_VERSION:-v([^}]+)
aquasecurity/trivy     v                    images/env/install.sh            TRIVY_VERSION:-v([^}]+)
controlplaneio/kubesec v                    images/env/install.sh            KUBESEC_VERSION:-v([^}]+)
kubernetes-sigs/bom    v                    images/env/install.sh            BOM_VERSION:-v([^}]+)
falcosecurity/falco    -                    images/env/install.sh            FALCO_VERSION:-([^}]+)
google/gvisor          release-             images/env/install.sh            GVISOR_VERSION:-release-([^}]+)
cert-manager/cert-manager v                 deploy/platform/system.yaml      version: v([0-9.]+)
cloudnative-pg/charts  cloudnative-pg-v     deploy/platform/system.yaml      chart: cloudnative-pg[[:space:]]+version: ([0-9.]+)
cloudnative-pg/charts  plugin-barman-cloud-v deploy/platform/system.yaml     chart: plugin-barman-cloud[[:space:]]+version: ([0-9.]+)
grafana/k6             v                    Makefile                         k6:([0-9.]+)
prometheus/prometheus  v                    Makefile                         prometheus:v([0-9.]+)
hetznercloud/packer-plugin-hcloud v        images/env/env.pkr.hcl           version[[:space:]]*=[[:space:]]*"= ([0-9.]+)"
EOF
exit $drift
