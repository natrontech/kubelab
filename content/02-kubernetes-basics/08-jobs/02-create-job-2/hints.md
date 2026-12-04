A Job spec has two fields that control how often and how wide it runs: `completions` and `parallelism`. They sit in `spec`, next to `template`.
---
Let kubectl write a first draft, then add the two fields:

```bash
kubectl create job update-web -n updates-dev --image=busybox:1.37 --dry-run=client -o yaml -- echo "Updating web" > job.yaml
```
---
The `spec` of the Job looks like this:

```yaml
spec:
  completions: 3
  parallelism: 2
  template:
    spec:
      containers:
      - name: update-web
        image: busybox:1.37
        command: ["/bin/sh", "-c"]
        args: ["echo Updating web"]
      restartPolicy: Never
```

Apply it with `kubectl apply -f job.yaml` and watch with `kubectl get pods -n updates-dev -w`.
