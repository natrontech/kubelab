Create a CronJob that runs a task every day at {{hour}}:00. A CronJob creates a new Job each time its schedule matches.

- Name: `{{cron}}`
- Namespace: `{{ns}}`
- Image: `busybox:1.37`
- Command: `date`
- Schedule: every day at {{hour}}:00 (cluster time, UTC)
