Create a CronJob that runs a task every day at 08:00. A CronJob creates a new Job each time its schedule matches.

- Name: `daily-run`
- Namespace: `news`
- Image: `busybox:1.37`
- Command: `date`
- Schedule: every day at 08:00 (cluster time, UTC)
