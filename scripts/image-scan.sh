#!/bin/sh
# CVE scan of the published images at the latest release tag (ADR 0008).
# Prints one line per vulnerability that has a fixed version and exits 1 if
# there is any, 2 if the scan failed. Usage: scripts/image-scan.sh [SEVERITIES],
# default HIGH,CRITICAL.
# Needs trivy and jq. No token: the repository and the images are public.
#
# kubelab-env stands in for the Hetzner snapshot: both run images/env/install.sh.
# The snapshot's Debian base (kernel, systemd, cloud-init, ssh) is not in the
# image. `lab provider-check` flags a snapshot older than 30 days instead.
set -eu
sev="${1:-HIGH,CRITICAL}"
repo=natrontech/kubelab
tag=$(git ls-remote --tags --refs "https://github.com/$repo.git" | sed 's,.*refs/tags/,,' |
	grep -E '^[0-9]{2}\.[0-9]+\.[0-9]+$' | sort -V | tail -n 1)
[ -n "$tag" ] || { echo "no release tag found" >&2; exit 2; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
echo "release $tag, $sev with a fixed version:"
found=0
for name in web lab env demo; do
	trivy image --quiet --image-src remote --platform linux/amd64 --scanners vuln \
		--severity "$sev" --ignore-unfixed --format json "ghcr.io/$repo-$name:$tag" >"$tmp/scan.json" || exit 2
	# One line per finding, stable across releases: the daily run compares lines with
	# what the issue already holds. OS packages go by distro, others by file path.
	# Printable ASCII only: text from an image must not end the report's code block.
	jq -r --arg img "kubelab-$name" '.Results[]? | (if .Class == "os-pkgs" then .Type else .Target end) as $t |
		.Vulnerabilities[]? | "\($img) \(.Severity) \(.VulnerabilityID) \(.PkgName) (\(.PkgPath // $t)) \(.InstalledVersion) -> \(.FixedVersion)" |
		gsub("[^ -~]"; "?")' \
		"$tmp/scan.json" | sort -u >"$tmp/lines"
	[ -s "$tmp/lines" ] && { cat "$tmp/lines"; found=1; }
done
[ "$found" = 0 ]
