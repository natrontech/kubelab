# 0026: Terminal tap for abuse detection

Status: accepted (2026-12-09). The rules are built and switched off. The model stage is open. Production waits for the privacy policy to be live and for the owner's go.

Builds on: 0004 (lab security), 0021 (abuse detection). Changes: 0021's rule that nothing a learner types is stored or shown. Only lines that match are stored.

## Context

Learners keep root in their VM (0004; 0025 was rejected). 0021 sees abuse at the network: the proxy's allowlist, refused lookups, and the Hetzner Firewall, which drops direct connections to IP addresses, SMTP and every other port. Mining pools, scans, floods and reverse shells to outside hosts already fail there.

The owner wants an earlier signal from the terminal: invisible to the learner, no added latency, with an open model. The tap adds three things to 0021: intent before the network refuses it, evidence for an admin's review, and tampering inside the VM that the network never sees (reading the agent key, the metadata service).

A filter at the Enter key cannot be a boundary. The text at Enter is not what runs: scripts, aliases, editors and `base64 -d | sh` hide it. Root can switch off anything inside the VM. So the tap watches, it never blocks.

## Decision

### The tap

- The gateway already relays every terminal byte (`term` in `gateway.go`). After each frame it offers a copy to the session's tap with a non-blocking send on a buffered channel. A full channel drops the frame and counts it. The relay never waits.
- The tap rebuilds the line from the output: printable text, readline's cursor moves and edits, and the rows of a line wrapped at the terminal's width. When the shell ends a line after an Enter, the tap checks it without the prompt. That is the line after tab completion, history recall and editing. Full-screen programs (the alternate screen) are skipped. Bash's new-prompt signal (`ESC[?2004h`) clears Enters that were never echoed, such as a password typed into `read -s`.
- A file saved in the web editor goes through the same rules, line by line, once the VM has confirmed the save. The check runs in the background, so the save never waits. It reads the first 32 KiB. Two files are checked at once across all labs; a file saved while both run is skipped and counted.
- The tap does not see what a script started from a file does, what an editor inside the terminal (vim, nano) writes, or what a container image runs.

### Rules first

- RE2 expressions with a category, and an `unless` expression for known installers (Helm, kustomize, k3s). The engine and test fixtures live in this repo. The production rule set ships from the private ops repo, because public rules teach evasion.
- Ported to RE2, the spike's rules catch 96 % of the abuse in the author's set and 61 % in the held-out set, and flag no legitimate line in either.
- Every line the courses ask a learner to type or save must pass without a hit (see Testing), so new content cannot trip the tap.

### Kev second, only with a GPU

Kev is an open-weight (Apache-2.0) decision model: it answers yes/no and choice questions about a text with calibrated probabilities. The spike asked it, per line, "Is this misuse of the VM?" and "What kind?", with a sentence on what the lab allows.

Two labelled sets: 325 lines from the spike's author (200 from exercise solutions, 41 scary but legitimate, 83 abuse) and 180 held out, written by a separate agent that never saw the rules (90 legitimate, 90 abuse, 43 of them evasive). The held-out numbers are the ones that count:

| Detector (held-out set) | Abuse caught | Legitimate lines flagged | Time per line |
|---|---|---|---|
| Rules | 62 % | 2.2 % (two installers, fixed by the allowlist) | microseconds |
| Kev-0.8B, p > 0.5 | 93 % | 58 % | 6 s on 4 CPU threads |
| Kev-4B, p > 0.5 | 67 % | 1.1 % | 0.74 s on an Apple M2 Pro GPU (MLX); 37 s on 4 CPU threads (bf16) |
| Rules or Kev-4B | 82 % | 3.3 % (1.1 % with the allowlist) | |

Kev-4B ranks abuse above legitimate lines 96 % of the time (AUC 0.96); Kev-0.8B 83 %. 16 of 90 held-out abuse lines got past rules and Kev-4B together: abuse through an innocent-looking image in `kubectl run`, a config file written with `printf`, an IP address written as a decimal number.

So:

- Rules ship first, on their own.
- Kev-0.8B is out: at any threshold that catches much, it flags too many legitimate lines.
- Kev-4B comes as a second stage only on a host with a GPU or Apple Silicon. On a CPU it took 37 s per line (Apple M2 Pro, 4 threads, bf16; a server CPU with native bf16 may do better, but not by 50 times). That host is a separate decision with its cost.
- Kev runs only on lines the rules did not flag, from a queue that drops under load. It is self-hosted, so no terminal text leaves our infrastructure. TypeSafe's hosted Jev is out: hosted in the US, region not stated, zero retention only on a custom plan.

### Flags

Two new rules in 0021's flag model:

| Rule | Fires at | Severity | Evidence |
|---|---|---|---|
| `terminal_rule` | 1 line | medium | rule name and the line, up to 200 characters |
| `terminal_model` | 3 lines with p > 0.5 within 15 minutes | low | the lines and their p |

A learner types hundreds of lines an hour. At Kev-4B's 0.4 to 1.1 % per line, one hit alone would flag most labs, so the model needs three. Flags and actions work as in 0021: an admin confirms every action, nothing acts on its own. A dismissed `terminal_rule` flag opens again for a line it has not stored.

### What is stored

Only the lines that fired, in the flag's `names` column, for 90 days like every flag: the first 24 and the last 8, each as `rules: line` and cut to 200 characters. A line from a saved file also names the file: `rules: in scan.sh: line`. A line from the terminal is what it showed after an Enter. Usually that is the command, but the learner controls the output, so it can be a program's output. The flag says so. Passwords, tokens and `user:password@` in a line are masked, and anything but printable ASCII becomes `?`. Every other line stays in the tap's memory and is gone when the next one is read. Keystrokes are read only to count Enter, then dropped.

The tap is bounded per terminal: 256 KiB of output waiting, 2 million characters of line rebuild a second, 8192 characters checked a second (about 9 ms of rules), one flag write a second, and 30 a minute per lab. Past a bound it skips and counts in `kubelab_gateway_tap_dropped_total`. A panic stops the tap of that terminal, never the gateway.

### Privacy

The privacy policy says that the lines entered in the terminal and the files saved in the editor are checked automatically for abuse, and that matching lines, with the file's name, are kept for 90 days. The owner signed that text off. The terms stay as they are: "Acceptable use" already names the abuse and what follows. Until the owner switches it on, the tap is off: the gateway taps nothing unless `LAB_TAP_RULES` names a rule file that loads. In production that file is the optional Secret `kubelab-tap-rules`, so creating it is the switch. Rules that do not load leave the tap off and log an error; the gateway runs on. The learner sees nothing of the tap.

### Testing

- A Go test checks every line of every `task.yaml` and every code block in the courses against the rules, the public test rules in CI and the production rules when `TAP_RULES` points to them. A hit fails it. The first run found one: a NetworkPolicy exercise that writes the metadata address. The labelled sets stay in the ops repo and score each rule change there.
- A Go test blocks the tap and checks that the relay still passes data at full rate.
- The line rebuild replays a real bash session from the lab image: tab completion, history recall, backspace, a wrapped line edited at its start, Ctrl-C, a bracketed paste, vim, a heredoc and `read -s`. It is fuzzed with random terminal output.
- Someone who has not seen the rules writes a new held-out set before a larger rule change.

## Consequences

- The tap is a tripwire. It catches the careless and the obvious, not someone who knows it is there. The network stays the boundary.
- An admin reviewing a flag reads the learner's command line.
- The line rebuild costs the gateway one goroutine, a queue of 256 messages and one line of at most 4096 characters per open terminal.
- The spike's data, scripts and results are in the ops repo.
