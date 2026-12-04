Look at the labels of the node with `kubectl get nodes --show-labels`. The `nodeSelector` goes into the Pod template of the Deployment.
---
Generate a Deployment manifest and add `nodeSelector` at the same level as `containers`:

```bash
kubectl create deployment webservice -n team-b --image=nginx:1.29-alpine --dry-run=client -o yaml > webservice.yaml
```
---
```yaml
    spec:
      nodeSelector:
        kubernetes.io/os: linux
      containers:
      - name: nginx
        image: nginx:1.29-alpine
```
