```bash
kubectl create cronjob get-up -n alarm --image=busybox:1.37 --schedule="0 6 * * 1-5" -- echo "Time to get up"
```

`0 6 * * 1-5` means minute 0 of hour 6 on weekdays 1 to 5, which are Monday to Friday. The list `1,2,3,4,5` means the same.
