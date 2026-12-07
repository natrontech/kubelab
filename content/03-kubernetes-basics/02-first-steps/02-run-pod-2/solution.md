Save this as `pod.yaml`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
  labels:
    tier: {{tier}}
spec:
  containers:
    - name: {{container}}
      image: redis:8.2-alpine
```

```bash
kubectl apply -f pod.yaml
kubectl get pods -n {{ns}}
```

`kubectl apply` sends the object in the file to the API server and creates it, or updates it if it exists. The namespace in `metadata` means you do not need `-n` on the command line. `kubectl run ... --dry-run=client -o yaml` is a quick way to get a draft. It names the container after the pod and adds the label `run={{pod}}`, so edit both before you apply. A pod's labels are what Services and Deployments select it by, and the container name is what `kubectl logs -c` and `kubectl exec -c` take.
