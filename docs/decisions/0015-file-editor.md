# 0015: In-page file editor with CodeMirror

- Status: accepted (built in `55d5db23`)
- Date: 2026-12-05
- Replaces: 0009 section 5 (openvscode-server) and the editor parts of its rollout step 3
- Extends: 0001 (lab plane), 0004 (lab security)

## Context

Learners who know neither nano nor vim struggle with YAML exercises. ADR 0009 planned openvscode-server in its own browser tab on `kubelab.run`. That needs the preview proxy, a second domain and a certificate first. It also costs memory on the 2 GB free VM and leaves the exercise page.

Most exercises need one thing: open a YAML file, change it, save it. An editor next to the terminal does that.

## Decision

- The exercise page gets a file pane: a tree that loads one directory at a time from `~`, tabs, and a CodeMirror 6 editor. File paths in the task text open the file.
- On wide screens the learner arranges the panes: the editor above, below, left or right of the terminal, and the task on the left or right. Grips drag a pane onto drop zones; a Layout menu does the same without a pointer. Handles resize the panes. Each browser keeps the layout.
- CodeMirror, not Monaco: about a tenth of the size, works on phones and with screen readers. The page imports it on the first opened file, so the exercise page does not load it.
- Transport: a new stream kind `fs` in `proto.Open`, on the agent tunnel of 0001. Operations are list, read and write. No new port, credential or egress rule.
- Path: browser → `/api/env/files` (session, owner, rate limit) → gateway `/internal/fs` (internal token, environment owner, rate limit per environment) → agent.
- Limits: 1 MB per file, 2000 entries per listing, 120 file requests per minute and 4 at once per environment. Only regular files are read or replaced, so `/dev/zero` or a FIFO cannot block the agent. Only UTF-8 text without NUL bytes is read or written. Writes go to a temp file in the same directory and are renamed over the target, keeping mode and owner.
- A write carries the version (mtime and size) the editor opened. The agent refuses a write when the file changed since, and the editor offers reload or overwrite.
- The learner is root in the VM (0004), so paths are not confined to `~`. The pane reaches no more than the terminal does.
- File contents are text in the KubeLab origin, never HTML, so nothing from the VM runs there. This is why the editor can live on kubelab.ch while previews (0009) cannot.
- An impersonating admin gets no file access, as they get no terminal.

## Consequences

- The preview proxy and `kubelab.run` are no longer needed for editing. 0009 keeps previews (sections 1 to 4 and 6).
- Editor requests count as activity, like terminal input.
- No search across files, multi-cursor extras or git in the first version.
- The web app accepts request bodies up to 1100 KB (`BODY_SIZE_LIMIT`, default 512 KB), so a 1 MB file can be saved.
