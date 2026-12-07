Most of the log is the control plane talking to itself. Narrow it to the namespace and to the two resources that matter, and print one line per event:

```bash
log=/var/log/kubernetes/investigation/audit.log
jq -r 'select(.objectRef.namespace == "{{team}}-backend" and (.objectRef.resource == "secrets" or .objectRef.subresource == "exec"))
  | [.requestReceivedTimestamp, .user.username, .verb, .objectRef.resource, .objectRef.name // "-", .objectRef.subresource // "-", .responseStatus.code] | @tsv' $log
```

Three users show up:

- One user opens an exec into a pod, but never lists or reads a Secret: debugging.
- One user reads and updates the Secret `api-tls`, but never lists the Secrets and never opens an exec: a certificate renewal.
- One user lists the Secrets, reads `{{secret}}` and opens a shell in a pod a minute later, all with success codes.

The third user did all three phases. Outside the namespace, the second and the third user both tried to list the Secrets in `kube-system` and got 403, so a refused request alone does not single out the attacker either. Record the findings and delete the user's RoleBinding:

```bash
echo <user> > /root/incident/attacker.txt
echo {{secret}} > /root/incident/secret.txt
kubectl -n {{team}}-backend get rolebindings -o wide
kubectl -n {{team}}-backend delete rolebinding <user>-edit
```

The annotation `authorization.k8s.io/reason` of each allowed event names the RoleBinding that allowed it, here `<user>-edit/{{team}}-backend`. That tells you what to remove, even when a RoleBinding has a name that hides its user.

At level `Metadata`, the log has who, what and when, but no request or response bodies: you see that a Secret was read, never its value. To know what the attacker ran in the shell you need more, for example Falco on the node. Rotate the value of `{{secret}}` too: deleting the RoleBinding stops the attacker, but they still have the copy they read.
