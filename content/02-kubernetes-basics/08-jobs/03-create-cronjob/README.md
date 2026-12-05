Create a CronJob that runs a task every day at {{hour}}:00. A [CronJob](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/) creates a new Job each time its schedule matches.

- Name: `{{cron}}`
- Namespace: `{{ns}}`
- Image: `busybox:1.37`
- Command: `date`
- Schedule: every day at {{hour}}:00 (cluster time, UTC)
