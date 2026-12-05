Create a CronJob that runs on the first day of every month at 03:{{minute}} and keeps the last {{keep}} successful Jobs. Older finished Jobs are removed automatically. Read more in [CronJob](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/#jobs-history-limits).

- Name: `{{cron}}`
- Namespace: `{{ns}}`
- Image: `busybox:1.37`
- Command: `echo "Releasing"`
- Schedule: on the first day of every month at 03:{{minute}} (cluster time, UTC)
- Successful Jobs to keep: `{{keep}}`
