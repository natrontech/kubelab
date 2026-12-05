```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: {{cron}}
  namespace: {{ns}}
spec:
  schedule: "{{minute}} 3 1 * *"
  successfulJobsHistoryLimit: {{keep}}
  jobTemplate:
    spec:
      template:
        spec:
          containers:
          - name: {{cron}}
            image: busybox:1.37
            command: ["echo", "Releasing"]
          restartPolicy: OnFailure
```

```bash
kubectl apply -f {{cron}}.yaml
```

`{{minute}} 3 1 * *` means minute {{minute}} of hour 3 on day 1 of every month. `successfulJobsHistoryLimit` tells the CronJob controller how many finished, successful Jobs to keep. It deletes older ones, and the default is 3.
