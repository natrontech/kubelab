# 0021: Lab abuse detection

Status: proposed (2026-12-07). Built in #572 (actions) and #589 (meter and flags), which wait for the owner's review. Automatic actions are a proposal only.

Builds on: 0004 (lab security), 0019 (agent operations), 0020 (observability).

## Context

0004 locks the boundary around each learner VM. Admins could list machines, but not see who runs which lab or what it does at the boundary. Abuse reports were traced by hand (`docs/runbooks/abuse.md`), and the only actions were a ban and the kill switch.

Learners are root in their VM. Anything measured inside it can be faked or switched off. So every signal here comes from what we run: the egress resolver and proxy (0004), and the lab plane's own records.

## Decision

### What admins see

`/admin/fleet` lists every running lab: the learner, the machine (size, ID, /64), the exercise open last, start time, time left, last activity as a time, checks run, and the lab's traffic over the last 15 minutes. It refreshes every 10 s. `/admin/fleet/labs.json` serves the same data to scripts and the Operator agent (0019).

Nothing a learner types or runs is stored or shown: no terminal content, keystrokes, command lines or full URLs. Watching a learner's terminal is a separate decision for the owner.

### Signals

| Signal                                              | Source  | Catches                                                                                 |
| --------------------------------------------------- | ------- | --------------------------------------------------------------------------------------- |
| Bytes sent and received through the proxy           | nginx   | Large uploads to allowlisted hosts                                                      |
| Proxy requests to names not on the allowlist        | nginx   | Name resolution set by hand (`curl --resolve`, `/etc/hosts`) to get around the resolver |
| Proxy requests to an IP address or an internal name | nginx   | Probing our side through the proxy                                                      |
| Refused lookups, and how many distinct names        | CoreDNS | Tools or malware reaching for mining pools, command servers, scan targets               |
| Distinct allowlisted names                          | nginx   | Unusual breadth                                                                         |

`lab meter` runs next to nginx and CoreDNS in the egress pod. nginx sends one syslog line per connection or request over loopback UDP. CoreDNS sends each refused lookup as dnstap. Neither waits for the meter. The meter keeps per /64 fifteen one-minute buckets, up to 64 distinct names as hashes, the last 8 names the proxy refused and the last 8 the resolver refused, for at most 1'024 prefixes. Its memory stays fixed whatever a VM sends. Lookups cannot push the proxy's names out.

Every pod in the cluster reaches the meter's port, and k3s enforces no IPv6 NetworkPolicy. So the meter answers only a bearer token (`LAB_METER_TOKEN`) that the orchestrator holds. The meter's image is the release that last changed `internal/meter`, the Go modules or the Dockerfile, not every release: a new image restarts the egress pod and cuts every lab's egress for a moment. The image scan covers only the newest release, so a fix in a module reaches the meter with the next module bump.

Once a minute the orchestrator asks the meter for each running lab's counts since that lab started, in whole minutes, so a previous learner on the same /64 does not count. It writes the counts, without names, to `vm.traffic`.

### Rules

Over the last 15 minutes, since the lab started:

| Rule              | Fires at                          | Severity | Evidence                                 |
| ----------------- | --------------------------------- | -------- | ---------------------------------------- |
| `internal_target` | 1 request                         | high     | count and the names the proxy refused    |
| `proxy_denied`    | 5 requests                        | medium   | count and the names the proxy refused    |
| `dns_refused`     | 300 lookups, or 50 distinct names | low      | count and the names the resolver refused |
| `bytes_out`       | 500 MB                            | medium   | count                                    |
| `destinations`    | 40 names                          | low      | count                                    |

- `internal_target`: no exercise sends a crafted Host or SNI to the egress address. One request is enough.
- `proxy_denied`: the resolver never points an unlisted name at the proxy. A VM gets there only by setting resolution by hand. One or two are a mistake; five in 15 minutes are a pattern.
- `dns_refused`: tools and exercises try unlisted names all the time (telemetry, typos, package mirrors). 300 is 20 a minute.
- Ignored names: the meter drops refused lookups of `ntp.hetzner.com` and `update.traefik.io` before it counts. An idle VM from a snapshot built before #735 looks them up by itself, up to 40 times a minute: systemd-timesyncd from the base image, and Traefik's version check. Every lab raised `dns_refused` from them alone. Newer snapshots turn both off (`images/env/install.sh`). The match is exact (`platform` in `internal/meter`): a name under them still counts, and so does a proxy request to them. A flood of these two names goes unseen, and it carries nothing out: the resolver never asks upstream. Drop the list once no VM runs a snapshot from before #735.
- `bytes_out`: uploads run at most 1 MB/s per connection. 500 MB means a steady upload of more than half a MB/s for 15 minutes. Image pulls are downloads and come through the mirror.
- `destinations`: the allowlist has 17 entries, some with subdomains.

The thresholds are constants in `services/lab/internal/orchestrator/traffic.go`. Changing one is a pull request.

The high and medium rules count proxy connections over TCP, whose source a VM cannot fake. Only `dns_refused` counts UDP lookups. If the provider lets one server send with another's source address (not tested), a VM could put lookups on another lab's count. That rule stays low.

Rules only flag. A flag is one row per lab and rule in `lab_flag`, refreshed every minute while the rule holds:

- The evidence text is ours: the rule's count. The names are learner text and sit in their own column, up to 32, first seen first. Later names only add to them, so a learner cannot replace the names that raised the flag with harmless ones.
- An admin who dismisses a flag dismisses it for that lab, until its count reaches ten times the count at dismissal. Then it opens again. A dismissed flag keeps its last seen time and evidence up to date on the user's page.
- Flags show on the fleet page and on the user's admin page, names as plain text. `labs.json` carries flags without names, the longest learner text in it. Account names and emails are learner text too, and still in it: an agent that reads `labs.json` must treat it as data (0019).
- A dismissed `destinations` flag stays dismissed: its count stops at 64, below ten times 40.

### Actions

Each takes a confirm step, writes an audit row first and is also reachable through `/admin/fleet/actions.json` (with `"confirm": true`):

- **Stop** the lab. Its work is saved as at a normal stop.
- **Suspend** the account: signed out, lab stopped, renewals stopped.
- **Quarantine** the machine. The gateway drops its /64 from the egress set at once. The VM archives its files to `evidence/<vm>.tar.gz`, loses its agent and is never recycled. The account cannot start labs while the machine is held. The machine is deleted after 24 h (up to 7 days), or earlier by an admin. The provider bills it until then.

Quarantine comes before suspend: a suspend stops the lab like a normal stop and leaves nothing to hold.

### What is stored, and for how long

| Data                                                                   | Where                       | Kept                                                              |
| ---------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------- |
| Counts per VM                                                          | Meter memory                | 15 minutes                                                        |
| Refused names, at most 8 per VM from the proxy and 8 from the resolver | Meter memory                | 15 minutes                                                        |
| A lab's latest counts, no names                                        | `vm.traffic`                | Overwritten every minute; goes with the VM row                    |
| Flags, with up to 32 refused names as evidence                         | `lab_flag`                  | 90 days after last seen; a dismissed flag 30 days after dismissal |
| Files of a quarantined VM                                              | Object storage, `evidence/` | 90 days                                                           |
| Who held which VM and address                                          | `vm_assignment`             | 90 days (0004)                                                    |
| Admin actions                                                          | `event`                     | Like every audit row                                              |

Flags and evidence archives have no foreign keys. They outlive a deleted account for their 90 days, like `vm_assignment`. The privacy policy needs a sentence for this; the pull request proposes one.

Open questions for the owner:

- nginx and CoreDNS still log every request with its hostname to the container log, for every VM, until k3s rotates the log. The runbook reads those lines. Now that flags carry their own evidence, they could log without hostnames.
- Flags are not in the account's data export. Showing a learner the flag while an admin looks into it would warn them. The Swiss FADP (Art. 26) allows a restriction for that; a request for access gets an answer by hand. Adding flags to the export is one query.

### What this does not see

- Traffic the Hetzner Firewall drops: direct connections to IP addresses, SMTP (25, 465, 587) and every other port. Cloud Firewalls keep no logs. These attempts fail, and we do not see them.
- DNS tunnels: the resolver never asks upstream, so a tunnel has no channel.
- CPU: the Hetzner metrics API takes one request per server on the project's shared hourly rate limit, which creates and deletes also use. A miner needs a pool, and reaching for one shows up as refused lookups or denied requests.
- Anything inside the VM, and the gateway tunnel, which carries only streams the gateway opens.
- A VM that stays under a threshold. 499 MB every 15 minutes is 48 GB a day without a flag. A rule over the lab's total needs counts the meter does not keep.
- Which flags are mistakes. `internal_target` also fires on `curl http://[<address>]/` with the egress address that `dig` returned, and `dns_refused` on a tutorial pod that loops `wget` to an unlisted name.

## Automatic actions: a proposal for the owner

1. Run with flags only for four weeks. Count per rule: flags raised, flags an admin acted on within an hour (stop, quarantine, suspend), flags dismissed.
2. Allow an automatic quarantine for a rule only if no flag of that rule was dismissed as a false positive in those weeks. Start with `internal_target` at three requests in 15 minutes: it has no legitimate trigger.
3. An automatic quarantine tells the admins, is audited as the system, and holds the account's labs until an admin decides. It never suspends the account, touches billing or deletes evidence early.
4. Suspend stays a human decision.

## Later: a real SIEM

- Count open flags per severity as a metric, with no labels beyond the severity, and alert on high ones through the scrape of 0020.
- Ship the egress logs and flags to a log store with search, such as the Loki step of 0020. It needs the hostname question above answered first.
- A SIEM such as Wazuh on the platform node, with correlation rules. Nothing of it can run inside learner VMs: root would switch it off.
- Flow logs at the provider. Hetzner offers none for Cloud Firewalls today. Getting them would mean routing learner VMs through a firewall of our own.

Reasons to start: abuse reports more than once a month, or more labs at once than an admin can read on one page.

## Follow-ups

- Attach a deny-all Hetzner Firewall to a quarantined server. Today the VM keeps TCP 443 to the gateway's address, and keeps internet access while the gateway is down, because the node holds on to the last prefix list.
- Capture processes, sockets, `/tmp`, `/home`, cron and systemd units before the stop, or take a provider snapshot. The evidence archive is written by the VM, so it is unverified.
- Test from a lab VM whether the provider drops packets with another server's source address. If not, count `dns_refused` from TCP lookups only.
- A total-bytes rule per lab, from `vm.traffic` summed by the orchestrator.
- Keep names that look internal in a list of their own in the meter. Today a learner can fill the 32 evidence names, or the meter's last 8, with junk before probing. The counts still show the probe.
- Scan the meter's image as well as the newest release.
- Give the Operator agent `actions.json` only once a person confirms each call. `confirm: true` proves intent, not a person.
- A quarantined VM keeps its assignment until it is deleted, so an IP lookup still finds its learner. That is intended: the evidence stays attributable.
- Count bytes while a connection runs. nginx logs them when it closes, so a long download shows late.
- On a prod deploy, refuse a checkout whose `deploy/` differs from the release tag. Today only a release older than the meter is refused.

## Consequences

- Admins see who runs what, and what crosses the boundary, within a minute.
- Hostnames are stored only on a flag. Counts are kept for the running lab only.
- One sidecar with a 64 MiB limit, and one request per running lab per minute. No new service to run.
- One Secret more: `LAB_METER_TOKEN`, in `kubelab-orchestrator` and in `kubelab-meter` in the egress namespace. Without it the meter counts but answers no one, and the fleet page shows no traffic and no flags.
- While the meter's container restarts, the egress pod is not ready and no lab has egress. Its input loops survive a panic, and fuzzing its parsers found none.
