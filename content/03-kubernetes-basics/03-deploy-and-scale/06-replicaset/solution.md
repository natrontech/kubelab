Write the ReplicaSet. The labels in the pod template must match the selector, or the API server rejects it.

```yaml
apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: {{rs}}
  namespace: {{ns}}
spec:
  replicas: {{replicas}}
  selector:
    matchLabels:
      app: {{app}}
  template:
    metadata:
      labels:
        app: {{app}}
    spec:
      containers:
        - name: nginx
          image: nginx:1.29-alpine
```

After `kubectl apply`, only {{replicas}} minus one nginx pods start. The pod `{{app}}-old` matches the selector and has no owner, so the ReplicaSet adopts it and counts it, although it runs busybox. Its owner is now `{{rs}}`:

```bash
kubectl get pods -n {{ns}} -l app={{app}} -o custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[0].image,OWNER:.metadata.ownerReferences[0].name
```

Delete it. The ReplicaSet sees one pod missing and starts another nginx pod:

```bash
kubectl delete pod {{app}}-old -n {{ns}}
```

Changing the label of `{{app}}-old` works too: the ReplicaSet releases a pod that no longer matches and replaces it.
