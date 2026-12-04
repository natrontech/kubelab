`kubectl describe secret` shows the keys of a Secret but not the values. A Secret is mounted like a ConfigMap, with a volume of type `secret` and a `volumeMounts` entry in the container.
---
Read a value with `kubectl get secret web-server-secrets -n purple -o jsonpath='{.data.username}' | base64 -d`. For the Pod, note that the volume field is `secretName`, not `name`.
---
```yaml
spec:
  containers:
  - name: simple-pod
    image: nginx:1.29-alpine
    volumeMounts:
    - name: secret
      mountPath: /secret
  volumes:
  - name: secret
    secret:
      secretName: web-server-secrets
```
