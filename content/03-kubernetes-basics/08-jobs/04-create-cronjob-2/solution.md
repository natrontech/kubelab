```bash
kubectl create cronjob {{cron}} -n {{ns}} --image=busybox:1.37 --schedule="0 {{hour}} * * 1-5" -- echo "Time to get up"
```

`0 {{hour}} * * 1-5` means minute 0 of hour {{hour}} on weekdays 1 to 5, which are Monday to Friday. The list `1,2,3,4,5` means the same.
