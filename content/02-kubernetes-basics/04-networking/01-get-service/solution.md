```bash
kubectl get services -n dev --no-headers | wc -l > /root/services.txt
cat /root/services.txt
```

`kubectl get services -n dev` prints one line per Service. `--no-headers` removes the header line, so `wc -l` counts only Services.
