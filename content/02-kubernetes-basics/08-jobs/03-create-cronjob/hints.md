The schedule uses the cron format with five fields: minute, hour, day of month, month and day of week. A `*` means "every".
---
`kubectl create cronjob` takes the schedule with `--schedule` and the command after `--`. Quote the schedule, because the shell would expand the `*` characters.
---
```bash
kubectl create cronjob daily-run -n news --image=busybox:1.37 --schedule="0 8 * * *" -- date
```
