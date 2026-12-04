```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: release
  namespace: development
spec:
  schedule: "45 3 1 * *"
  successfulJobsHistoryLimit: 6
  jobTemplate:
    spec:
      template:
        spec:
          containers:
          - name: release
            image: busybox:1.37
            command: ["echo", "Releasing"]
          restartPolicy: OnFailure
```

```bash
kubectl apply -f release.yaml
```

`45 3 1 * *` means minute 45 of hour 3 on day 1 of every month. `successfulJobsHistoryLimit` tells the CronJob controller how many finished, successful Jobs to keep. It deletes older ones, and the default is 3.
