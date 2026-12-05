```bash
kubectl create cronjob {{cron}} -n {{ns}} --image=busybox:1.37 --schedule="0 {{hour}} * * *" -- date
kubectl get cronjob {{cron}} -n {{ns}}
```

`0 {{hour}} * * *` means minute 0 of hour {{hour}}, on every day of every month and every weekday. The CronJob controller creates a Job from `jobTemplate` each time the schedule matches. To test it without waiting, run `kubectl create job --from=cronjob/{{cron}} test-run -n {{ns}}`.
