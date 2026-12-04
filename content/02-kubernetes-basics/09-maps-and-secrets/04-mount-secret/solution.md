```bash
kubectl describe secret web-server-secrets -n purple
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: simple-pod
  namespace: purple
spec:
  containers:
  - name: simple-pod
    image: nginx:1.29-alpine
    volumeMounts:
    - name: web-server-secret-volume
      mountPath: /secret
  volumes:
  - name: web-server-secret-volume
    secret:
      secretName: web-server-secrets
```

```bash
kubectl apply -f pod.yaml
kubectl exec simple-pod -n purple -- cat /secret/username
```

The `secret` volume writes each key of the Secret as a file. The kubelet decodes the base64 values, so the files contain plain text. The volume lives in memory (tmpfs), so the values never touch the node's disk.
