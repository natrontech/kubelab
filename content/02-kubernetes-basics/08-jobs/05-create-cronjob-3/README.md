Create a CronJob that runs on the first day of every month at 03:45 and keeps the last 6 successful Jobs. Older finished Jobs are removed automatically.

- Name: `release`
- Namespace: `development`
- Image: `busybox:1.37`
- Command: `echo "Releasing"`
- Schedule: on the first day of every month at 03:45 (cluster time, UTC)
- Successful Jobs to keep: `6`
