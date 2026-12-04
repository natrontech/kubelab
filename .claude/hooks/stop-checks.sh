#!/usr/bin/env bash
# Stop: runs `make check-fast` when code changed since the last green run.
# Exit 2 sends the failure back. Never loops: skips when stop_hook_active is set.
set -u
input="$(cat)"
[[ "$(printf '%s' "$input" | jq -r '.stop_hook_active // false' 2>/dev/null)" == "true" ]] && exit 0
ROOT="${CLAUDE_PROJECT_DIR:-$(pwd)}"
cd "$ROOT" || exit 0
[[ -f Makefile ]] && make -n check-fast >/dev/null 2>&1 || exit 0
changed="$(git status --porcelain --untracked-files=all | awk '{print $NF}' | grep -Ev '(^docs/|\.md$|^\.claude/)' || true)"
[[ -z "$changed" ]] && exit 0
mkdir -p .claude/.state
current="$( { git diff HEAD; git ls-files -o --exclude-standard | while IFS= read -r f; do cat "$f" 2>/dev/null; done; } | shasum -a 256 | cut -d' ' -f1)"
[[ -f .claude/.state/last-green && "$(cat .claude/.state/last-green)" == "$current" ]] && exit 0
if ! out="$(make check-fast 2>&1)"; then
  { echo "make check-fast failed. Fix it before finishing. Last 80 lines:"; printf '%s\n' "$out" | tail -n 80; } >&2
  exit 2
fi
printf '%s' "$current" > .claude/.state/last-green
