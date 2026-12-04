```bash
kubectl create cronjob daily-run -n news --image=busybox:1.37 --schedule="0 8 * * *" -- date
kubectl get cronjob daily-run -n news
```

`0 8 * * *` means minute 0 of hour 8, on every day of every month and every weekday. The CronJob controller creates a Job from `jobTemplate` each time the schedule matches. To test it without waiting, run `kubectl create job --from=cronjob/daily-run test-run -n news`.
