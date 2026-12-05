```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: {{job}}
  namespace: {{ns}}
spec:
  completions: {{completions}}
  parallelism: {{parallelism}}
  template:
    spec:
      containers:
      - name: {{job}}
        image: busybox:1.37
        command: ["/bin/sh", "-c"]
        args: ["echo Updating web"]
      restartPolicy: Never
```

```bash
kubectl apply -f job.yaml
kubectl get pods -n {{ns}}
```

`completions: {{completions}}` tells the Job controller to wait for {{completions}} successful Pods. `parallelism: {{parallelism}}` limits how many Pods run at the same time, so you see {{parallelism}} Pods first and more as earlier ones finish. Job Pods need `restartPolicy` `Never` or `OnFailure`, because a container that ends must not be restarted forever.
