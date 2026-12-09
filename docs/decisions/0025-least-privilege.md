# 0025: Least privilege in the lab VM

Status: rejected (2026-12-09), never built. Learners keep full root in their VM (0004).

The owner first accepted this design, then dropped it the same day: least privilege takes too much away from the learning, above all in the CKA and CKS tasks that need node root. The VM stays the boundary. The boot key is accepted only while the VM boots, bound to its address and replaced on rebuild, so a root learner who reads user-data gains nothing reusable. The rest of this record is kept as written for reference.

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
- Cluster read covers `nodes`, `namespaces`, `persistentvolumes`, `storageclasses`, `ingressclasses`, `runtimeclasses`, `priorityclasses`, `customresourcedefinitions`, `gatewayclasses`, `csidrivers` and `apiservices`: `get`, `list` and `watch`, no subresources. `nodes/proxy` is kubelet exec.

A free sudo rule is never a grant. A sudo rule for `systemctl`, `journalctl`, `tee`, `cp`, `sed`, `sqlite3`, `mount`, `sysctl`, `ip`, `ctr`, `podman` or `kubectl` is root (GTFOBins). Writing `config.yaml`, a static pod manifest, the kubelet config or an AppArmor profile is root too. A narrow-looking rule that hands out root is worse than honest root, because it hides the grant. sudo's `NOEXEC` does not help: the allowed command itself writes files as root.

So `node` grants come only from a catalog in the harness, each entry reviewed like agent code:

| Kind | Entries | For |
|---|---|---|
| Read ACL on a path | containerd `config.toml`, the CNI conflist | cni-config |
| Directory writable by `learner` | `/var/lib/kubelet/seccomp/profiles`, `/etc/kubernetes/enc`, `/etc/kubernetes/audit`, `/etc/falco/rules.d` | seccomp, secrets-encryption, falco |
| Tool with one capability, executable by one group | `nft` with `cap_net_admin` (no DAC override, so no file reads) | host-firewall |
| Checked helper `kubelab-node <verb>` (root, one job, input validated) | `crictl` reads and `stop` in the task's namespaces; `static-pod` (server dry run under `baseline`, then copy: the kubelet runs static pods whatever admission says); `apparmor load` (only `/etc/apparmor.d/k8s-*`, no includes outside `tunables` and `abstractions`); `k3s-config` (k3s reads a root-owned copy; the restart checks the learner's `config.yaml` against a flag allowlist without `authorization-mode`, `disable-admission-plugins` or kubelet paths); `falco restart`; `unit <name>` (polkit rule for one unit) | crictl, static-pod, apparmor, cis-benchmark, restrict-api-access, secrets-encryption, falco, host-footprint |

Each helper gets its own `security-reviewer` run and a fuzz test of its input.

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
- Never grantable below `root`: `persistentvolumes` other than the hostPath rule below, `nodes/proxy`, `escalate`, `bind`, `impersonate` on users and groups, `certificatesigningrequests/approval`, webhook configurations, `validatingadmissionpolicies` and their bindings, `helm.cattle.io` objects (helm-controller runs as cluster-admin), and Secrets outside owned namespaces.
- Namespaced rights are bound only by RoleBindings in owned namespaces. A ClusterRoleBinding for a namespaced resource would reach `kube-system`, which Pod Security exempts.
- `access: root` labels the exercise's namespaces `pod-security.kubernetes.io/enforce=privileged`.

### Admission guards

Below `root`, the API server holds these, not the learner's goodwill:

- Pod Security cluster default `enforce: baseline`, `warn` and `audit: restricted`, exempt `kube-system` and `kubelab-system`: an `AdmissionConfiguration` passed with `kube-apiserver-arg`, as in the k3s hardening guide. A namespace a learner creates gets `baseline` too.
- ValidatingAdmissionPolicies, binding everyone but cluster-admin:
  - `pod-security.kubernetes.io/*` labels never get the value `privileged` (the PSA exercise sets `baseline` and `restricted`);
  - `kube-system`, `kube-public`, `kube-node-lease` and `kubelab-system` are not deleted;
  - a hostPath PersistentVolume names exactly `/srv/kubelab/pv/<one DNS label>`. One level, so a symlink a pod plants inside one volume cannot be the parent of another. No `local` volumes;
  - StorageClasses of `rancher.io/local-path` carry no `nodePath`, `pathPattern` or `allowUnsafePathPattern`.
- kubelet `seccomp-default=true`: pods without a profile get `RuntimeDefault`.
- `/srv/kubelab/pv` is mode 0700, mounted `nosuid,nodev`.

The PV and StorageClass rules are proven with a probe before `cluster` ships. If one does not hold, the exercise that needs it moves to `root`.

### What runs as whom

| Piece | Runs as |
|---|---|
| Agent | root. Key and env stay 0600 root. Children it starts as `learner` get a fixed environment (never the agent's, which holds the boot key) and no group 0. |
| Terminal | `learner`, home `/home/learner`, through the same `dtach` session |
| Setup, cleanup | root, in a mount namespace with `/home` masked. Writes into the learner's home run as `learner` through the agent's helper. |
| Checks | root with `/home` masked, except checks that read, run or source learner files or call learner Services: they run as `learner` (new check field `as: learner`). `http` checks follow no redirects. |
| File editor | `learner`, through the same helper |
| Save | cluster state as root, against a member allowlist; the home as `learner` |
| Restore | cluster state as root, against the same allowlist; the home as `learner`. Nothing in the home comes back setuid or root-owned. |

The helper is the only path from root into the home: a short-lived `lab` process started as `learner` with supplementary groups reset. Root never opens, writes or `chown`s a path inside the home, so a symlink the learner plants (`~/.kube/config -> /etc/shadow`) points the write at a file `learner` cannot touch. Platform state (the setup mark, the token) lives in `/var/lib/kubelab`.

Content CI runs setup and checks with `/home` masked too, so any root access to the home fails the test.

Two holes exist only once the learner is not root, and this closes them. `linux-basics/shell-scripts` runs the learner's script and a login shell that sources the learner's `.bashrc.d` as root: with a normal learner that is root in one step. And a root `mkdir -p ~/x/y` follows a symlink at `~/x`.

### The learner's kubeconfig

- k3s writes its own kubeconfig with mode 0600 (`write-kubeconfig-mode` in `00-kubelab.yaml`). k3s's `kubectl` falls back to that file when no kubeconfig is set and sends its client certificate next to any `--token`, so it must stay unreadable.
- The agent creates a ServiceAccount in `kubelab-system` with a new name per grant (`learner-<n>`), writes a token kubeconfig through the helper and renews the token.

### Grant, switch, revoke

- A lab with no exercise open (a free practice lab) runs at `user`.
- Opening an exercise: setup runs, then the agent applies the grant (RoleBindings, the ClusterRole, the sudoers drop-in, namespace labels) and restarts the learner's shell if the grant changed. The terminal shows one line: "Shell restarted: this exercise gives you …".
- Leaving `cluster`: the agent deletes the ServiceAccount and every cluster-scoped RBAC, storage and admission object without the platform's label. RBAC matches subjects by name, so the new name per grant also orphans bindings the learner made for the old one.
- Leaving `node`: the agent removes the ACLs and the group, empties the catalog's directories, puts back the image's k3s config and restarts k3s if it changed. The helpers checked every input, so nothing the learner applied outlives the grant.
- `root` is not revocable inside the VM. Root can leave a setuid file, a cron job, a sudoers file, a patched agent, or a client certificate signed with the k3s CA key, which every save keeps. The control plane marks a VM tainted when it grants `root` or restores a tainted cluster; the VM never reports its own taint. Opening a lower-level exercise from a tainted VM moves the learner to a fresh VM from the warm pool, restores their home, and recycles the tainted VM. The cluster starts fresh with a new CA. Other exercises' namespaces are deleted on every switch already (`cleanupOthers`), so the move loses little.
- Every save from before this ADR came from a root learner and counts as tainted. A tainted save restores its cluster only into a lab that opens a `root` exercise. Any other exercise gets the home and a fresh cluster.

### Exams

The CKA and CKS give candidates `sudo -i` on every node (Linux Foundation, "Important instructions"). Our CKA practice exam draws from Kubernetes advanced and Cluster administration (3 `root` tasks), the CKS exam from Security (2). An exam runs at the union of the grants of the tasks it drew, in a lab that is not reused; if it drew a `root` task, it runs at `root`. The CKAD exam draws from Kubernetes basics and never needs more than `cluster`.

### Learner-facing

- The task page shows the level in one chip: "You: learner", "+ cluster rights", or "sudo, as in the exam".
- Below `root`, `sudo`, `poweroff`, `reboot` and `shutdown` are shell functions that print one line, for example `This exercise runs without root. Everything it needs works as learner.` or `Use Stop lab in the menu to end the lab.` They are hints, not controls.
- Package installs need root. Below `root`, tools go to `~/.local/bin`.
- The motd stops saying "you are root".

### Other changes in the image

- A `learner` user with `/etc/subuid` and `/etc/subgid`, and `uidmap` and `passt` for rootless Podman.
- `sudo` mode 4750, group `kubelab-sudo`, which `learner` joins only at `root`. Below `root` the setuid binary is not executable for the learner at all (sudo 1.9.16p2 is in the range of CVE-2025-32463; whether Debian's `+deb13u5` carries the fix is unconfirmed).
- nftables on the VM: `169.254.169.254` only for uid 0, and for uid 0 only until cloud-init is done. Pods never. This closes user-data and metadata reads below `root`, also through a check.
- `/etc/rancher/k3s/config.yaml` goes back to root. Exercises that edit it are `root`.

### CI

- Lint: `access` is valid, `allow` appears only with `cluster` or `node`, `node` only with `node`, and both name catalog entries.
- The content test runs every solution as `learner` with exactly the declared grant, and the checks must pass. It runs the solution once more at the next lower level, and the checks must fail. The first proves no exercise needs more than it says, the second that it asks for no more than it needs.
- After setup, it asserts that no ServiceAccount in the exercise's namespaces holds more than the grant (`kubectl auth can-i --as`). The namespace admin can mint tokens for and impersonate those ServiceAccounts.

### Rollout

1. Image and agent: the learner user, the helper, the scoped kubeconfig, admission guards, the nftables rule, home saves. An absent `access` field means `root` (today's behaviour, as `learner` with sudo), so nothing breaks while the catalog moves. Every lab stays tainted until step 3.
2. The content field, lint and the CI check, then the catalog course by course: Linux basics and Containers (19, all `user`), Kubernetes basics and advanced (80), Cluster administration and Security (34, every `node` and `root` task, plus the helpers). Each course PR sets `access` on every task and fixes setups that start learner-owned files and processes as root.
3. Once every task declares `access`, the default flips to `user`.

A learner in the middle of a course when step 1 ships: their saved lab holds `/root`. The first restore copies `/root/exercise` and `/root/.bashrc.d` into `/home/learner` through the helper (regular files and directories only, no links). A terminal open at the switch restarts once. Exercise text that names `/root/...` changes with its course PR.

## Consequences

- Most exercises lose nothing. Five CKA and CKS tasks keep sudo as in the exam; eleven others get node grants and differ a little from the exam's `sudo -i` workflow (for example, `sudo kubelab-k3s restart` applies a checked `config.yaml`).
- Checks stay fakeable inside the learner's own namespaces and home. Certificates keep saying "completed".
- Leaving a `root` exercise for a lower one costs a VM move, about the time of a warm start.
- Rootless Podman behaves differently from root Podman: ports below 1024 need `net.ipv4.ip_unprivileged_port_start`, and containers run in the learner's user namespace.
- Unprivileged user namespaces stay on for rootless Podman. A kernel bug reachable from them (nf_tables is the usual one) is still a path to root and the agent key. The hypervisor, the firewall and the gateway's distrust of the VM stay the boundary.
- Content CI runs each solution up to twice more.

## Decided

- 2026-12-09, owner: keep root (0004), reject this ADR. It replaces the decisions below.

- 2026-12-09, owner: of the 19 tasks that need node access, 14 get the narrowest grant (6 native, 8 through checked helpers). Only the 5 above keep sudo, and leaving one moves the learner to a fresh VM.

- 2026-12-09, owner: free practice labs without an exercise run at `user`.
- 2026-12-09, owner: a practice exam runs at the union of the grants of the tasks it drew.
