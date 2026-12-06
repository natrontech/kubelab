Put the two rules above the catch-all rule in `/etc/kubernetes/audit/policy.yaml`:

```yaml
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages: [RequestReceived]
rules:
- level: Metadata
  resources:
  - group: ""
    resources: ["secrets"]
- level: RequestResponse
  namespaces: ["audit-{{team}}"]
  resources:
  - group: ""
    resources: ["configmaps"]
- level: None
```

Then add the flags to `/etc/rancher/k3s/config.yaml` and restart k3s:

```yaml
kube-apiserver-arg:
- audit-policy-file=/etc/kubernetes/audit/policy.yaml
- audit-log-path=/var/log/kubernetes/audit/audit.log
- audit-log-maxage={{maxage}}
- audit-log-maxbackup={{maxbackup}}
```

```bash
systemctl restart k3s
kubectl -n audit-{{team}} get secret {{secret}}
tail -n 1 /var/log/kubernetes/audit/audit.log | jq '{level, verb, user: .user.username, objectRef}'
```

The API server checks the rules from the top and uses the first one that matches. Secrets come first, so a Secret in `audit-{{team}}` gets `Metadata` and never `RequestResponse`: the log shows who read it, but not its value. Any request that matches neither rule falls through to `level: None`. `omitStages: [RequestReceived]` drops the extra event that each request would write before its response.

Without `--audit-log-maxage` and `--audit-log-maxbackup` the API server keeps every old log file forever. `--audit-log-maxsize` (in megabytes) decides when it starts a new file.

On kubeadm, `kube-apiserver.yaml` needs the same four flags with two dashes, plus a `hostPath` volume and a `volumeMount` for `/etc/kubernetes/audit/policy.yaml` and for `/var/log/kubernetes/audit/`. The kubelet restarts the API server when the manifest changes. If it does not come back, `crictl ps -a` and the container's logs show the flag or path it rejects.
