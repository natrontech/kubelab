#!/usr/bin/env bash
# PreToolUse (Edit|Write): blocks edits that need the owner or break history.
set -u
command -v jq >/dev/null 2>&1 || exit 0
file="$(jq -r '.tool_input.file_path // ""')"
[[ -z "$file" ]] && exit 0
ROOT="${CLAUDE_PROJECT_DIR:-$(pwd)}"
OPS="${KUBELAB_OPS_DIR:-$HOME/code/github.com/natrontech/kubelab-ops}"
rel="${file#"$ROOT"/}"

deny() {
  jq -n --arg r "$1" '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $r}}'
  exit 0
}

case "$file" in
  "$OPS"/brief/*) deny "The brief belongs to the owner. Propose the change in STATUS.md under 'Decisions needed'." ;;
esac
case "$rel" in
  .env|*/.env|*.env.local|*.env.production) deny "Real env files are off limits. Edit .env.example instead." ;;
esac
# Committed migrations are immutable.
if [[ "$rel" == apps/web/drizzle/*.sql ]] && git -C "$ROOT" ls-files --error-unmatch "$rel" >/dev/null 2>&1; then
  deny "Migration $rel is committed. Generate a new migration instead."
fi
exit 0
