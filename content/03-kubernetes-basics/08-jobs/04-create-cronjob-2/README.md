Create a CronJob that runs only on working days, Monday to Friday, at 0{{hour}}:00. Use numbers for the days of the week. Read more in [CronJob](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/#schedule-syntax).

- Name: `{{cron}}`
- Namespace: `{{ns}}`
- Image: `busybox:1.37`
- Command: `echo "Time to get up"`
- Schedule: Monday to Friday at 0{{hour}}:00 (cluster time, UTC)
