#!/usr/bin/env bash
# SessionStart: injects status, open decisions and new feedback from kubelab-ops.
set -u
command -v jq >/dev/null 2>&1 || exit 0
ROOT="${CLAUDE_PROJECT_DIR:-$(pwd)}"
OPS="${KUBELAB_OPS_DIR:-$HOME/code/github.com/natrontech/kubelab-ops}"
ctx=""
if [[ -f "$OPS/STATUS.md" ]]; then
  ctx+="kubelab-ops STATUS.md (first 50 lines):"$'\n'"$(head -n 50 "$OPS/STATUS.md")"$'\n\n'
else
  ctx+="No STATUS.md in $OPS (set KUBELAB_OPS_DIR if the repo lives elsewhere)."$'\n'
fi
if [[ -d "$OPS/feedback" ]]; then
  n="$(grep -l '^status: new' "$OPS"/feedback/*.md 2>/dev/null | wc -l | tr -d ' ')"
  [[ "$n" != "0" ]] && ctx+="$n new feedback notes in $OPS/feedback. Triage them first."$'\n'
fi
branch="$(git -C "$ROOT" branch --show-current 2>/dev/null)"
dirty="$(git -C "$ROOT" status --porcelain 2>/dev/null | wc -l | tr -d ' ')"
ctx+="Git: branch ${branch:-detached}, ${dirty} changed files."
jq -n --arg c "${ctx:0:8000}" '{hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $c}}'
