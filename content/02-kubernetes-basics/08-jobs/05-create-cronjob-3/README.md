Create a CronJob that runs on the first day of every month at 03:{{minute}} and keeps the last {{keep}} successful Jobs. Older finished Jobs are removed automatically.

- Name: `{{cron}}`
- Namespace: `{{ns}}`
- Image: `busybox:1.37`
- Command: `echo "Releasing"`
- Schedule: on the first day of every month at 03:{{minute}} (cluster time, UTC)
- Successful Jobs to keep: `{{keep}}`
