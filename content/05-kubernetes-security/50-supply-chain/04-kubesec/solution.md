Scan the original first, to see what kubesec objects to:

```bash
kubesec scan /root/{{app}}.yaml | jq '.[0] | {score, critical: [.scoring.critical[] | {id, points}]}'
```

`Privileged` costs 30 points, `HostNetwork` and `HostPID` 9 each, `AllowPrivilegeEscalation` 7. Delete the first three settings, set `allowPrivilegeEscalation: false`, then add the hardening from `scoring.advise`. The pod spec in `/root/{{app}}.yaml`:

```yaml
    spec:
      serviceAccountName: default
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 10001
        runAsGroup: 10001
        seccompProfile:
          type: RuntimeDefault
      containers:
      - name: {{app}}
        image: busybox:1.37
        command: ["sh", "-c", "while true; do echo \"$(date) {{app}} tick\"; sleep 30; done"]
        securityContext:
          allowPrivilegeEscalation: false
          readOnlyRootFilesystem: true
          capabilities:
            drop: ["ALL"]
        resources:
          requests: { cpu: 10m, memory: 16Mi }
          limits: { cpu: 100m, memory: 32Mi }
```

```bash
kubesec scan /root/{{app}}.yaml | jq '.[0].score'
kubectl apply -f /root/{{app}}.yaml
kubectl -n scan-{{app}} rollout status deployment {{app}}
```

kubesec scores this spec at 15. A privileged container can do almost anything on the node, `hostPID` shows it every process of the node, and `hostNetwork` puts it on the node's network. An app that only prints a line needs none of them.

Each point that kubesec adds stands for a real protection:

- `runAsNonRoot` with a `runAsUser` above 10000: the process is not root, and its user id does not collide with a user on the node.
- `readOnlyRootFilesystem`: an attacker cannot drop tools into the container.
- `capabilities.drop: ["ALL"]` and `allowPrivilegeEscalation: false`: the process cannot gain privileges later.
- Requests and limits: one pod cannot starve the node.
- `automountServiceAccountToken: false`: the pod gets no API token it does not use.

The busybox command needs no write access and no capability, so the pod starts with all of these. A real app may need an `emptyDir` for `/tmp` when the root filesystem is read-only.

kubesec gives 3 points for any `serviceAccountName`, even `default`. A score is a guide, not proof: read what each rule checks with `kubesec print-rules`. kubesec downloads the Kubernetes JSON schema from GitHub at every scan to validate the manifest, so it needs that address.
