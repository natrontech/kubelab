The third field of a cron schedule is the day of the month. How many finished Jobs a CronJob keeps is set in its spec, not in the schedule.
---
`kubectl create cronjob` sets the schedule, but not the history limit. Generate YAML with `--dry-run=client -o yaml`, then add `successfulJobsHistoryLimit` to the CronJob `spec`.
---
```bash
kubectl create cronjob release -n development --image=busybox:1.37 --schedule="45 3 1 * *" --dry-run=client -o yaml -- echo "Releasing" > release.yaml
```

Add `successfulJobsHistoryLimit: 6` under `spec:` and run `kubectl apply -f release.yaml`.
