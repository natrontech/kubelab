# 0025: Least privilege in the lab VM

Status: accepted (2026-12-09), not built. The owner's decisions are under "Decided". Revised the same day after a sweep of every place the change lands ("Where it lands"), a test plan ("Testing"), a second `security-reviewer` pass and probes in the local env image.

Changes: 0004 ("learners keep full root"), 0015 (the file editor reaches any path), 0016 (`config.yaml` belongs to the learner). Builds on: 0001, 0005, 0023.

## Context

Every learner is root in their VM today (0004). The terminal, the file editor, setup, checks and the save all run as root, and k3s writes its admin kubeconfig with mode 0644. A normal Unix user alone changes nothing: with that kubeconfig, `kubectl auth can-i '*' '*'` says `yes`, and a privileged pod with `hostPath: /` gives `chroot /host id -u` = `0` (probe in the local env image).

The owner wants least privilege, decided exercise by exercise: the learner works as a normal user and gets only what the exercise needs.

What root gives a learner, and what least privilege changes:

| Root lets a learner | Least privilege |
|---|---|
| Fake checks, so a "completed" certificate | Narrows it. A learner can still fake a check that reads only their own namespaces or home. Certificates keep saying "completed". |
| Read the agent key, stop or replace the agent, craft tunnel frames | Closes it below `root`. |
| Read user-data (boot key) | Does not close it alone: the metadata service answers every local user and every pod. Needs the nftables rule below. |
| Abuse egress, mine, scan | Does not close it. A normal user and any pod connect out the same way. 0004 and 0021 stay the control. |
| Power off or break the VM | Closes it below `root`. |
| Keep root across exercises and saves (setuid files, sudoers, a client certificate signed with the k3s CA key) | Shapes the design: root cannot be taken back inside the same VM. |

Evidence: every exercise's solution ran as an unprivileged user in the local env image, first with a kubeconfig scoped to the exercise's namespaces, then with cluster-admin, then as root. 80 of 133 passed in the first stage, 18 needed cluster rights and 28 root. 7 failed on the runner in every stage or need a VM. Read with the errors, the catalog needs:

| Course | user | cluster | node | root |
|---|---|---|---|---|
| Linux basics | 11 | 0 | 0 | 0 |
| Containers | 8 | 0 | 0 | 0 |
| Kubernetes basics | 61 | 3 | 0 | 0 |
| Kubernetes advanced | 9 | 7 | 0 | 0 |
| Cluster administration | 1 | 1 | 3 | 3 |
| Kubernetes security | 12 | 4 | 8 | 2 |
| **Total** | **102** | **15** | **11** | **5** |

Most of the gap between the raw run and this table is setup that starts files and processes as root which the learner then changes (4 Linux tasks), rootless Podman, which the image cannot run yet (10 tasks), and roles `admin` lacks (3 tasks). The per-exercise results are in the ops repo. A `security-reviewer` pass on the first draft found the holes the sections below close.

## Decision

### Four levels

An exercise declares one level. The default is `user`.

| Level | Linux | Kubernetes |
|---|---|---|
| `user` | `learner` (uid 1000), no sudo | `kubelab-learner` in the exercise's namespaces, read on a fixed list of cluster objects, Pod Security `baseline` |
| `cluster` | as `user` | plus cluster-scoped rules from an allowlist, still `baseline` |
| `node` | as `cluster`, plus named node grants from a reviewed catalog | as `cluster` |
| `root` | `learner` with `sudo`, as in the CKA and CKS exams | cluster-admin |

- `kubelab-learner` is the built-in `admin` role plus write on `limitranges`, `pods/resize`, and Gateway API `gateways` and `httproutes`. The evidence run shows `admin` alone misses these, and three tasks need them.
- Cluster read covers `nodes`, `namespaces`, `persistentvolumes`, `storageclasses`, `ingressclasses`, `runtimeclasses`, `priorityclasses`, `customresourcedefinitions`, `gatewayclasses`, `csidrivers`, `csinodes`, `apiservices`, `clusterroles`, `clusterrolebindings`, and `metrics.k8s.io` nodes and pods: `get`, `list` and `watch`, no subresources. `nodes/proxy` is kubelet exec. Two RBAC tasks name a seeded ClusterRoleBinding the learner has to find, and `top-pods` reads node metrics.

A free sudo rule is never a grant. A sudo rule for `systemctl`, `journalctl`, `tee`, `cp`, `sed`, `sqlite3`, `mount`, `sysctl`, `ip`, `ctr`, `podman` or `kubectl` is root (GTFOBins). Writing `config.yaml`, a static pod manifest, the kubelet config or an AppArmor profile is root too. A narrow-looking rule that hands out root is worse than honest root, because it hides the grant. sudo's `NOEXEC` does not help: the allowed command itself writes files as root.

So `node` grants come only from a catalog in the harness, each entry reviewed like agent code:

| Kind | Entries | For |
|---|---|---|
| Read ACL on a path | containerd `config.toml`, the CNI conflist | cni-config |
| Directory writable by `learner` | `/var/lib/kubelet/seccomp/profiles`, `/etc/kubernetes/enc` | seccomp, secrets-encryption |
| Read ACL on a file | Falco's alert file (Falco runs as a service with `file_output`) | falco |
| Checked helper `kubelab-node <verb>` (root, one job, input validated) | `crictl` reads and `stop` in the task's namespaces; `static-pod` (server dry run in a fixed `baseline` namespace, never `kube-system`, which Pod Security exempts; it writes the object the server returned, not the learner's file, because the kubelet runs static pods whatever admission says); `apparmor load` (one profile per file in `/etc/apparmor.d/k8s-*`, named `k8s-*`, with no attachment path, no hats and no `change_profile`, includes only from `tunables` and `abstractions`: otherwise a profile could replace the container runtime's own profile or attach to the agent); `k3s-config` (k3s reads a root-owned copy. The helper compares the learner's copy with the task's starting copy and applies only these changes: `kube-apiserver-arg` `anonymous-auth` and `profiling` set to `true` or `false`, `token-auth-file` removed, `encryption-provider-config` set to the one fixed path; `kubelet-arg` `read-only-port=0`. Those are all the five node tasks need. Anything else is refused, because keys such as `write-kubeconfig`, `token-auth-file`, `client-ca-file`, `authentication-config` or `kubelet-arg` paths are root. A file a flag names is validated and copied to a root-owned path first; an encryption config holds only `aescbc`, `aesgcm`, `secretbox` or `identity`, never `kms`. The platform's own drop-in uses `kube-apiserver-arg+` so its flags come last); `secret-prefix` (prints the storage prefix of one Secret, never the value); `kube-bench` (fixed arguments, prints the report); `nft` (takes JSON only, validated in Go: tables named `inet learner_*`, no `include`, no `flush ruleset`, no other table named. Text input could `include` a root file and print it in the error. A raw `cap_net_admin` could drop the platform's metadata rule); `falco restart`; `unit <name>` (stops, disables and masks one unit and removes the files setup registered for it) | crictl, static-pod, apparmor, cis-benchmark, restrict-api-access, secrets-encryption, falco, host-firewall, host-footprint |

The learner reaches the helpers as `kubelab-node <verb>`, a client of a root-owned Unix socket the agent serves. The agent checks the caller's uid with `SO_PEERCRED` and the open grant's verb list. No sudo below `root`: joining `kubelab-sudo` would reopen CVE-2025-32463, which needs no sudoers entry. Each helper gets its own `security-reviewer` run and a fuzz test of its input.

`root` stays for five tasks where the skill itself is the privilege: approving a client certificate request (it can sign `system:masters`, and nothing native checks a request's subject), copying the k3s datastore (the copy holds every Secret), restoring etcd through a static pod that mounts host paths, removing a user's sudo rights, and writing an audit policy whose log can capture tokens.

### Content format

```yaml
access: node            # user | cluster | node | root, default user
kubernetes:             # cluster and node
  allow: [clusterrolebindings]
node:                   # node only, names from the catalog
  - k3s-config
```

- `allow` names entries of a reviewed allowlist in the harness, not free RBAC rules. Each entry expands to explicit group, resource and verbs, never `*`, and may name single objects (`coredns-custom` in `kube-system`, which setup creates empty: other ConfigMaps there, such as the local-path provisioner's, are node root). `clusterroles` and `clusterrolebindings` never include `bind` or `escalate`, so Kubernetes' own escalation check holds: a learner binds only rights they already have.
- `namespaces` (create, delete, label) is grantable because the admission guards below keep Pod Security labels fixed and system namespaces undeletable.
- Never grantable below `root`: `persistentvolumes` other than the hostPath rule below, `nodes/proxy`, `escalate`, `bind`, `impersonate` on users and groups, `certificatesigningrequests/approval`, webhook configurations (a webhook receives every object it matches, Secrets included), mutating admission policies, `helm.cattle.io` objects (helm-controller runs as cluster-admin), Secrets outside owned namespaces, and writes in `kube-system` except named objects.
- `validatingadmissionpolicies` and their bindings are grantable as one entry, `admission-policies`: create, and `update` and `delete` only on the names the task gives. A validating policy can only refuse, but it can refuse the agent's own requests: a probe showed a policy that refuses ServiceAccount deletes stopping even cluster-admin. Kubernetes exempts admission objects from admission, so no platform policy can limit what a learner's policy matches. Leaving a task with this entry therefore moves the learner to a fresh VM, as leaving `root` does. One task (`allowed-registries`) uses it.
- Entries that name objects take rendered parameters (`clusterrolebindings: ["{{crb}}"]`), so a delete reaches the task's object and no platform object.
- Namespaced rights are bound only by RoleBindings in owned namespaces. A ClusterRoleBinding for a namespaced resource would reach `kube-system`, which Pod Security exempts.
- `access: root` labels the exercise's namespaces `pod-security.kubernetes.io/enforce=privileged`.
- Setup that needs a privileged workload (a CSI driver) puts it in a namespace setup labels `privileged` and the learner holds no write rights in, with read through `view` if the task needs it.
- Setup calls `lab as-learner -- <command>` for everything that must belong to the learner: files in the home, processes the learner later stops, and rootless containers (Podman keeps one store per user).

### Admission guards

Below `root`, the API server holds these, not the learner's goodwill:

- Pod Security cluster default `enforce: baseline`, `warn` and `audit: restricted`, exempt `kube-system` and `kubelab-system`: an `AdmissionConfiguration` passed with `kube-apiserver-arg`, as in the k3s hardening guide. A namespace a learner creates gets `baseline` too.
- ValidatingAdmissionPolicies, binding everyone but cluster-admin:
  - `pod-security.kubernetes.io/*` labels never get the value `privileged` (the PSA exercise sets `baseline` and `restricted`);
  - `kube-system`, `kube-public`, `kube-node-lease` and `kubelab-system` are not deleted;
  - a hostPath PersistentVolume names exactly `/srv/kubelab/pv/<one DNS label>`. One level, so a symlink a pod plants inside one volume cannot be the parent of another. No `local` volumes;
  - StorageClasses of `rancher.io/local-path` carry no `nodePath`, `pathPattern` or `allowUnsafePathPattern`.
  - the `pod-security.kubernetes.io/*-version` labels are `latest` or absent: an old version checks less;
  - RoleBindings and ClusterRoleBindings a learner makes name no Group, no `system:` user and no ServiceAccount in `kubelab-system` or `kube-system`. Otherwise a binding to `system:serviceaccounts` would hand the rights on to the next grant's ServiceAccount;
  - a PersistentVolume a learner makes has only a hostPath source of the shape above, and a `claimRef` only into owned namespaces. The local-path provisioner's own ServiceAccount is exempt.
- kubelet `seccomp-default=true`: pods without a profile get `RuntimeDefault`.
- `/srv/kubelab/pv` and local-path's `/var/lib/rancher/k3s/storage` are mode 0700 and bind-mounted `nosuid,nodev`. A probe showed why: a `baseline` pod running as root planted a setuid binary and a 0666 block device in its volume. Only the 0700 parent (k3s's default for local-path) kept the learner from both.

The PV and StorageClass rules are proven with a probe before `cluster` ships. If one does not hold, the exercise that needs it moves to `root`.

### What runs as whom

| Piece | Runs as |
|---|---|
| Agent | root. Key and env stay 0600 root. Children it starts as `learner` get a fixed environment (never the agent's, which holds the boot key) and no group 0. |
| Terminal | `learner`, home `/home/learner`, through the same `dtach` session |
| Setup, cleanup | root, in a mount namespace with `/home` masked. Writes into the learner's home run as `learner` through the agent's helper. |
| Checks | root with `/home` masked, except checks that read, run or source learner files: they run as `learner` (new check field `as: learner`). One task may mix both. `http` checks always run as `learner` and follow no redirects. Checks of node tasks read effective state (the loaded AppArmor profile, the live ruleset, k3s's running arguments), never only the file the learner wrote. Expected values a check compares against (a certificate fingerprint) live in root state, not in the home. |
| File editor | `learner`, through the same helper |
| Save | cluster state as root, against a member allowlist; the home as `learner` |
| Restore | cluster state as root, against the same allowlist; the home as `learner`. Nothing in the home comes back setuid or root-owned. |

The helper is the only path from root into the home: a short-lived `lab` process started as `learner` with supplementary groups reset. Root never opens, writes or `chown`s a path inside the home, so a symlink the learner plants (`~/.kube/config -> /etc/shadow`) points the write at a file `learner` cannot touch. Platform state (the setup mark, the token) lives in `/var/lib/kubelab`, mode 0700, and the save's allowlist includes it: without the mark, a restored lab would run setup again and wipe the learner's work. Root scripts run in `/var/lib/kubelab/work`, not in `/root`. The shared terminal's `dtach` socket moves to a directory `learner` owns.

Content CI runs setup and checks with `/home` masked too, so any root access to the home fails the test. Root checks never print what they read: `{{content}}` and the output tail are for `as: learner` checks only. Otherwise a symlink in a learner-writable path outside the home (`/tmp`, the seccomp directory) turns a check's `fail` message into a file reader.

Two holes exist only once the learner is not root, and this closes them. `linux-basics/shell-scripts` runs the learner's script and a login shell that sources the learner's `.bashrc.d` as root: with a normal learner that is root in one step. And a root `mkdir -p ~/x/y` follows a symlink at `~/x`.

### The learner's kubeconfig

- k3s writes its own kubeconfig with mode 0600 (`write-kubeconfig-mode` in `00-kubelab.yaml`). k3s's `kubectl` falls back to that file when no kubeconfig is set and sends its client certificate next to any `--token`, so it must stay unreadable.
- The agent creates a ServiceAccount in `kubelab-system` with a new name per grant (`learner-<n>`), writes a token kubeconfig through the helper and renews the token.

### Grant, switch, revoke

- A lab with no exercise open (a free practice lab) runs at `user`.
- Opening an exercise: setup runs, then the agent applies the grant (RoleBindings, the ClusterRole, the sudoers drop-in, namespace labels) and restarts the learner's shell if the grant changed. The terminal shows one line: "Shell restarted: this exercise gives you …".
- Leaving `cluster`: the agent first deletes the ServiceAccount. It lives in `kubelab-system`, where the learner has no rights, and below the `admission-policies` entry nothing the learner made can refuse the delete. Its tokens stop working within 10 s (the API server's token cache; probe), also tokens a learner copied into a pod. Tokens are issued for 10 minutes and renewed by the agent, as a backstop. Then the agent strips finalizers from and deletes every cluster-scoped RBAC and storage object that is not the platform's. Platform objects are known by UID, recorded in `/var/lib/kubelab`, because a learner can copy a label. Last, it runs `kubectl auth can-i --list` as the next grant's ServiceAccount: anything beyond that grant fails the revoke, and after three tries the VM counts as tainted and the learner moves.
- Leaving `node`: the agent removes the ACLs and the group, empties the catalog's directories, unloads AppArmor profiles the image does not ship, deletes `learner_*` nft tables, removes static pods the helper wrote, puts back the image's k3s config and restarts k3s if it changed. The helpers checked every input, so nothing the learner applied outlives the grant.
- `root` is not revocable inside the VM. Root can leave a setuid file, a cron job, a sudoers file, a patched agent, or a client certificate signed with the k3s CA key, which every save keeps. The control plane marks a VM tainted when it grants `root` or restores a tainted cluster; the VM never reports its own taint. Opening a lower-level exercise from a tainted VM moves the learner to a fresh VM from the warm pool, restores their home, and recycles the tainted VM. The move closes the lab's VM assignment and opens one for the new VM, so traffic and abuse records stay with the right VM. The cluster starts fresh with a new CA. Other exercises' namespaces are deleted on every switch already (`cleanupOthers`), so the move loses little.
- Every restore ends with a revoke to the level of the exercise the lab opens, so a save from `cluster` or `node` brings back nothing that outlives its grant.
- Every save from before this ADR came from a root learner and counts as tainted. A tainted save restores its cluster only into a lab that opens a `root` exercise. Any other exercise gets the home and a fresh cluster.

### Exams

The CKA and CKS give candidates `sudo -i` on every node (Linux Foundation, "Important instructions"). Our CKA practice exam draws from Kubernetes advanced and Cluster administration (3 `root` tasks), the CKS exam from Security (2). An exam runs at the union of the grants of the tasks it drew, in a lab that is not reused; if it drew a `root` task, it runs at `root`. The CKAD exam draws from Kubernetes basics and never needs more than `cluster`.

### Learner-facing

- The task page shows the level in one chip: "You: learner", "+ cluster rights", "+ node tools", or "sudo, as in the exam".
- Below `root`, `sudo`, `poweroff`, `reboot` and `shutdown` are shell functions that print one line, for example `This exercise runs without root. Everything it needs works as learner.` or `Use Stop lab in the menu to end the lab.` They are hints, not controls.
- Package installs need root. Below `root`, tools go to `~/.local/bin`.
- The motd stops saying "you are root".

### Other changes in the image

- A `learner` user with `/etc/subuid` and `/etc/subgid`, and `uidmap` and `passt` for rootless Podman.
- `sudo` mode 4750, group `kubelab-sudo`, which `learner` joins only at `root`. Below `root` the setuid binary is not executable for the learner at all (sudo 1.9.16p2 is in the range of CVE-2025-32463; whether Debian's `+deb13u5` carries the fix is unconfirmed).
- nftables on the VM: `169.254.169.254` only for uid 0, and for uid 0 only until cloud-init is done. Pods never. This closes user-data and metadata reads below `root`, also through a check.
- `/etc/rancher/k3s/config.yaml` goes back to root. Exercises that edit it get a learner copy and apply it with `kubelab-node k3s-config`.
- Rootless Podman needs a user systemd instance for health checks (`loginctl enable-linger learner`, `XDG_RUNTIME_DIR` in the shell) and `podman unshare` for `podman image mount`. The docker driver used in content CI needs a volume for the learner's container storage.

### Content that changes

A read of all 133 tasks found 78 that change: text in 44, setup in 63 (43 only write into the home), checks in 61 (55 need `as: learner`). The ones that change the task itself:

| Task | Why | Change |
|---|---|---|
| `mount-volume` | Pod Security `baseline` refuses its inline hostPath | a PVC on a platform hostPath PV |
| `create-pod-capabilities` | `SYS_TIME` is outside `baseline` and sets the node's clock | drop `ALL`, add `NET_BIND_SERVICE` |
| `immutable-containers` | setup runs a privileged Deployment | drop `privileged` |
| `file-permissions` | `chown` to another user is root | `chgrp` to a group `learner` is in |
| `trivy-scan`, `find-the-miner` | the root containerd socket | scan through rootless Podman; map the process through `/proc` and the pod UID. Both move to `user`. |
| `cluster-dns` | the fix reads `kube-system` and restarts CoreDNS | entry: read pods, logs and Services in `kube-system`, update `coredns-custom` by name. CoreDNS picks up an override in about 30 s without a restart (probe), so no restart grant. |
| `pod-security-admission`, `seccomp`, `metadata-endpoint` | the platform now does what the task teaches (`baseline` default, `RuntimeDefault`, metadata closed) | new text, checks that fail until the learner acts |
| `gateway-api`, `ingress-tls`, `csi-driver` | the text reads `kube-system` | reach Traefik on `127.0.0.1` or read through the task's grant |
| `shell-scripts`, `kubeconfig-context`, `migrate-removed-apis` | checks run learner code as root | `as: learner` |

### Testing

Three questions decide whether a task ships at its level. Each has a test that runs in CI, not a review habit.

**The learner gets what the task needs.**

- The content test runs every solution as `learner` with exactly the declared grant, for two seeds, and the checks must pass.
- It records every `forbidden`, `Permission denied` and `Operation not permitted` the solution prints. Any one fails the test: the solution tried something its grant does not cover. A solution that shows a refusal on purpose wraps the command in `expect-deny`.
- The `learner` agent solves every task that changes level, text or setup from the README and hints alone, in a lab at the declared level. It reports every refusal it met and every workaround it reached for. One workaround is a finding.
- Setup leaves every file and process the learner must change owned by `learner`: the content test runs `find ~ ! -user learner`, outside Podman's storage, and fails on output.

**The learner gets nothing more.**

- The content test runs the solution once more at the next lower level, and the checks must fail. For `cluster` and `node` it also drops each `allow` and `node` entry in turn, and the checks must fail each time: every entry is needed.
- The grant for each level and each entry is written as `kubectl auth can-i --list` into a file in the repo. A change to the grant shows up in the PR diff and needs a `security-reviewer` run. A Go test fails any generated rule with `*`, `escalate`, `bind`, `impersonate` on users or groups, cluster-wide Secrets, `nodes/proxy`, CSR approval, webhooks or mutating policies.
- An escape suite runs as `learner` at every level in the env image, and every case must be refused: reading `k3s.yaml`, `agent.env` and the agent key; `sudo -n true` below `root`; a privileged, hostPath, hostNetwork or hostPID pod; relabelling a namespace `privileged`; binding `cluster-admin`; a pod or token in `kube-system`; Secrets outside owned namespaces; a hostPath PV outside `/srv/kubelab/pv`; a StorageClass with `nodePath`; writing to `/etc`, `/usr` or `/var/lib`. On a VM it adds the metadata service (from the shell and from a pod), `poweroff`, and the boot key in user-data. It runs once more at the union of every `allow` and `node` entry, the widest grant an exam can hold.
- Each `kubelab-node` verb has a Go fuzz test and a table of hostile inputs: symlinks, `..`, absolute paths, includes, flags outside the allowlist, privileged or hostPath manifests, `kms`, foreign table names, `flush ruleset`.
- The boot check compares `find / -xdev -perm /6000` with an allowlist.
- Persistence: for each entry, a script does what a hostile learner would with it (a ClusterRoleBinding to `system:serviceaccounts`, a copied platform label, a finalizer, a token copied into a pod, an extra AppArmor profile, an nft table, a static pod, a k3s flag), then leaves the task. Afterwards the cluster's objects, `can-i --list` for the next grant's ServiceAccount, the loaded AppArmor profiles, the nft ruleset, the static pod directory and k3s's running arguments must equal the image's. After leaving `root` or `admission-policies`, the lab runs on a different VM.
- Restore drops hostile archive members: symlinks, hard links, setuid files, device files, absolute paths, `..`, root-owned files in the home, and setuid files and device nodes inside saved volumes.
- `can-i` files prove a grant is not wider than written, not that it is narrow: each new entry's file is read in the PR by a `security-reviewer`.

**No task needs a trick, and no check can be tricked.**

- `passingEarly` stays: a check that passes right after setup fails the test.
- Lint fails a check that reads `~` or `/home`, or runs `bash -l`, `source` or a learner script, without `as: learner`. The runner masks `/home` for root checks, so a check missing `as` fails in CI instead of working by accident.
- Node checks read effective state, so writing the expected file without applying it fails. Each node task's PR shows that run.
- Lint fails `/root`, "you are root" and `sudo` in a task's text below `root`, and in the app's help and copy.

**Lifecycle** (e2e and the platform test): a lab switches `user`, `cluster`, `node`, `root` and back, with the shell restart line and the `can-i` list checked at each step; the move to a fresh VM; a save from before this ADR restored into `/home/learner`; a CKA exam with and without a `root` task; a free practice lab at `user`.

### Where it lands

A sweep of the repo outside `content/` found about 155 places, in the agent and wire protocol (14), the check runner (7), the gateway (10), the orchestrator and drivers (18), the image (18), the database (5), the task schema and lint (13), exercise start, exams and lab APIs (14), copy and UI (17), tests (14), the content runner and CI (12), and docs and agent rules (14). Easy to miss: the restore extracts any member as root today, the setup mark only survives because all of `/root` is saved, scripts run with `/root` as working directory, the `dtach` socket sits in root's `/run`, a check's `fail` message can print `{{content}}` of a file root read, and the help text promises that namespaces and the cluster always come back.

### Rollout

Each step is its own PR with tests. Until a task declares `access`, it runs at `root` as today, so nothing breaks while the catalog moves.

1. Agent, gateway and wire protocol: the `as` field, the identity switch, the masked `/home`, the helper, a fixed environment for children, `http` checks without redirects. The default stays root and unmasked: no change a learner sees.
2. Image: the `learner` user, rootless Podman, `sudo` 4750, `k3s.yaml` 0600, the admission guards, `seccomp-default`, the nftables rule, the boot check and the escape suite. Absent `access` labels the exercise's namespaces `privileged`, so the guards change nothing yet.
3. Task schema, grant apply and revoke, the shell restart, and the content test's new runs (declared level, lower level, entry drop, refusal scan, `can-i` files). Lint rules.
4. Saves: home and cluster split, the member allowlist, the taint, the VM move, the legacy restore.
5. The `kubelab-node` verbs, each with its course PR.
6. The catalog, course by course: Linux basics and Containers (19), Kubernetes basics (64), Kubernetes advanced (16), Cluster administration (8), Kubernetes security (26). Each PR sets `access` on every task, makes the content changes above, and runs the `learner` agent.
7. The default flips to `user`, absent `access` fails lint, and the help, FAQ, marketing and docs stop saying learners are root.

A learner in the middle of a course when step 1 ships: their saved lab holds `/root`. The first restore copies `/root/exercise` and `/root/.bashrc.d` into `/home/learner` through the helper (regular files and directories only, no links). A terminal open at the switch restarts once. Exercise text that names `/root/...` changes with its course PR.

## Consequences

- Most exercises lose nothing. Five CKA and CKS tasks keep sudo as in the exam; eleven others get node grants and differ a little from the exam's `sudo -i` workflow (for example, `kubelab-node k3s-config` applies a checked `config.yaml`).
- Checks stay fakeable inside the learner's own namespaces and home. An `as: learner` check runs as the learner, who can read its spec in `/proc`; the spec holds no secret. Certificates keep saying "completed".
- Leaving a `root` exercise for a lower one costs a VM move, about the time of a warm start.
- Rootless Podman behaves differently from root Podman: ports below 1024 need `net.ipv4.ip_unprivileged_port_start`, and containers run in the learner's user namespace.
- Unprivileged user namespaces stay on for rootless Podman. A kernel bug reachable from them (nf_tables is the usual one) is still a path to root and the agent key. The hypervisor, the firewall and the gateway's distrust of the VM stay the boundary.
- Content CI runs each solution once more, plus once per entry for the 26 `cluster` and `node` tasks.

## Decided

- 2026-12-09, owner: of the 19 tasks that need node access, 14 get the narrowest grant (6 native, 8 through checked helpers). Only the 5 above keep sudo, and leaving one moves the learner to a fresh VM.

- 2026-12-09, owner: free practice labs without an exercise run at `user`.
- 2026-12-09, owner: a practice exam runs at the union of the grants of the tasks it drew.
