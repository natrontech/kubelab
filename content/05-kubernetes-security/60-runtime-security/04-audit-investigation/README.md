Someone with access to `{{team}}-backend` stole a Secret in the last hour and a half. Find the attacker in the API server's [audit log](https://kubernetes.io/docs/tasks/debug/debug-cluster/audit/) and take away their access.

Three users work in `{{team}}-backend`: `{{u1}}`, `{{u2}}` and `{{u3}}`. Each of them has a RoleBinding to the ClusterRole `edit` there. The attacker did three things in that namespace, in this order: listed the Secrets, read one of them and opened a shell in a pod. The other two users also work in the namespace, so a single event does not prove anything.

The log is `/var/log/kubernetes/investigation/audit.log`, one JSON event per line, at level `Metadata`.

- Write the attacker's username to `/root/incident/attacker.txt`.
- Write the name of the Secret the attacker read to `/root/incident/secret.txt`.
- Delete the attacker's access to `{{team}}-backend`. The other two users keep theirs.

[jq](https://jqlang.org/manual/) filters the log, for example by `.user.username`, `.verb`, `.objectRef` and `.responseStatus.code`. A request that streams, like an exec, writes two events with the same `auditID`: one when the response starts and one when it ends.
