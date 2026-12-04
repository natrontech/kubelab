Create a CronJob that runs only on working days, Monday to Friday, at 06:00. Use numbers for the days of the week.

- Name: `get-up`
- Namespace: `alarm`
- Image: `busybox:1.37`
- Command: `echo "Time to get up"`
- Schedule: Monday to Friday at 06:00 (cluster time, UTC)
