```bash
kubectl get services -n {{ns}} --no-headers | wc -l > /root/services.txt
cat /root/services.txt
```

`kubectl get services -n {{ns}}` prints one line per Service. `--no-headers` removes the header line, so `wc -l` counts only Services.
