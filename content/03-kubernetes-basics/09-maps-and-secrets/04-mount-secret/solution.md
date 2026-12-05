```bash
kubectl describe secret {{secret}} -n {{ns}}
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
spec:
  containers:
  - name: {{pod}}
    image: nginx:1.29-alpine
    volumeMounts:
    - name: {{secret}}-volume
      mountPath: /{{dir}}
  volumes:
  - name: {{secret}}-volume
    secret:
      secretName: {{secret}}
```

```bash
kubectl apply -f pod.yaml
kubectl exec {{pod}} -n {{ns}} -- cat /{{dir}}/username
```

The `secret` volume writes each key of the Secret as a file. The kubelet decodes the base64 values, so the files contain plain text. The volume lives in memory (tmpfs), so the values never touch the node's disk.
