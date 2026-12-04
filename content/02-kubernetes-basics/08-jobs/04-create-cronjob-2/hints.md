The fifth field of a cron schedule is the day of the week. `0` is Sunday, `1` is Monday, and so on. A range like `2-4` covers every day in between.
---
Use `kubectl create cronjob` with `--schedule`. Put the hour and minute in the first two fields and the weekday range in the last field.
---
```bash
kubectl create cronjob get-up -n alarm --image=busybox:1.37 --schedule="0 6 * * 1-5" -- echo "Time to get up"
```
