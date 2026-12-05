#!/usr/bin/env bash
# Release notes from conventional commits since the previous tag.
# Usage: scripts/release-notes.sh <tag>   (the tag may not exist yet: then HEAD)
# Before tagging, add this output on top of CHANGELOG.md under "## <tag>" (served at /changelog).
set -euo pipefail
tag=${1:?usage: release-notes.sh <tag>}
to=$tag
git rev-parse -q --verify "refs/tags/$tag" >/dev/null || to=HEAD
# CalVer tags (26.12.1) first; the first release falls back to the last legacy v* tag.
prev=$(git describe --tags --abbrev=0 --match '[0-9]*' "$to^" 2>/dev/null || git describe --tags --abbrev=0 "$to^" 2>/dev/null || true)
range=${prev:+$prev..}$to

git log --no-merges --format='%s' "$range" | awk -v prev="$prev" -v tag="$tag" '
  match($0, /^[a-z]+(\([^)]*\))?!?: /) {
    head = substr($0, 1, RLENGTH - 2); text = substr($0, RLENGTH + 1)
    type = head; sub(/[(!].*/, "", type)
    scope = ""; if (match(head, /\([^)]*\)/)) scope = substr(head, RSTART + 1, RLENGTH - 2)
    # /changelog renders this as HTML: a commit subject must not inject markup.
    gsub(/</, "\\&lt;", text); gsub(/</, "\\&lt;", scope)
    line = "- " (scope != "" ? "**" scope ":** " : "") text
    if (head ~ /!$/) breaking = breaking line "\n"
    else if (type == "feat") feat = feat line "\n"
    else if (type == "fix") fix = fix line "\n"
    else if (type == "perf" || type == "security") other = other line "\n"
  }
  END {
    if (breaking) printf "## Breaking changes\n\n%s\n", breaking
    if (feat) printf "## New\n\n%s\n", feat
    if (fix) printf "## Fixed\n\n%s\n", fix
    if (other) printf "## Other\n\n%s\n", other
    if (!breaking && !feat && !fix && !other) print "Maintenance release."
    if (prev) printf "Full changelog: %s...%s\n", prev, tag
  }'
