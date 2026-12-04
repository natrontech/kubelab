Look at the Pod with `kubectl get pod counter -n counting-service -o yaml`. The sidecar `count-log-1` shares the volume `varlog` with the main container. Your new container needs the same volume mount.
---
You cannot add a container to a running Pod. Save the Pod to a file, add the new container under `containers`, and replace the Pod:

```bash
kubectl get pod counter -n counting-service -o yaml > counter.yaml
```

`kubectl replace --force -f counter.yaml` deletes the old Pod and creates the new one.
---
The new entry in the `containers` list:

```yaml
  - name: count-log-2
    image: busybox:1.37
    args: [/bin/sh, -c, 'tail -n+1 -F /var/log/2.log']
    volumeMounts:
    - name: varlog
      mountPath: /var/log
```
