```bash
kubectl get pod {{pod}} -n {{ns}} -o yaml > {{pod}}.yaml
# add the count-log-2 container to the containers list
kubectl replace --force -f {{pod}}.yaml
kubectl logs -n {{ns}} {{pod}} -c count-log-2
```

The container to add:

```yaml
  - name: count-log-2
    image: busybox:1.37
    args: [/bin/sh, -c, 'tail -n+1 -F /var/log/2.log']
    volumeMounts:
    - name: varlog
      mountPath: /var/log
```

The containers of a Pod are fixed once it exists, so `replace --force` deletes the Pod and creates it again. All containers mount the same `emptyDir` volume, so the sidecar can read the file the main container writes and print it to its own log.
