#!/usr/bin/env bash
# PostToolUse (Edit|Write): formats the edited file. Best effort, never blocks.
set -u
command -v jq >/dev/null 2>&1 || exit 0
file="$(jq -r '.tool_input.file_path // ""')"
[[ -z "$file" || ! -f "$file" ]] && exit 0
ROOT="${CLAUDE_PROJECT_DIR:-$(pwd)}"
case "$file" in
  *.go) command -v gofmt >/dev/null && gofmt -w "$file" >/dev/null 2>&1 ;;
  *.ts|*.js|*.svelte|*.json|*.css|*.yaml|*.yml|*.html)
    [[ -x "$ROOT/node_modules/.bin/prettier" ]] && "$ROOT/node_modules/.bin/prettier" --write --ignore-unknown --log-level silent "$file" >/dev/null 2>&1 ;;
esac
exit 0
