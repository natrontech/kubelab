```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: update-web
  namespace: updates-dev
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

```bash
kubectl apply -f job.yaml
kubectl get pods -n updates-dev
```

`completions: 3` tells the Job controller to wait for three successful Pods. `parallelism: 2` limits how many Pods run at the same time, so you see two Pods first and then a third one. Job Pods need `restartPolicy` `Never` or `OnFailure`, because a container that ends must not be restarted forever.
