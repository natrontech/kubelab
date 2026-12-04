`kubectl create deployment` has no flag for the rollout history, so write a manifest. `kubectl explain deployment.spec` lists every field of the Deployment spec.

---

The field is `spec.revisionHistoryLimit`. Generate a starting manifest with `kubectl create deployment sun --image=httpd:2.4-alpine --replicas=2 -n summer --dry-run=client -o yaml > sun.yaml`, add the field and apply the file.

---

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: sun
  namespace: summer
spec:
  replicas: 2
  revisionHistoryLimit: 4
  selector:
    matchLabels:
      app: sun
  template:
    metadata:
      labels:
        app: sun
    spec:
      containers:
      - name: httpd
        image: httpd:2.4-alpine
```

Save it as `sun.yaml` and run `kubectl apply -f sun.yaml`.
