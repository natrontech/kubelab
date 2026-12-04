```bash
kubectl logs snow -n winter -c process-file
kubectl get pod snow -n winter -o yaml > snow.yaml
# In snow.yaml, change /data-dir/wrong-data.txt to /data-dir/data.txt
kubectl replace --force -f snow.yaml
kubectl logs snow -n winter -c process-file
```

Init containers run to completion before the main containers start, and both share the `emptyDir` volume. The init container wrote `wrong-data.txt`, but the main container reads `data.txt`. Container commands are immutable, so `kubectl replace --force` deletes the pod and creates it again with the fixed path.
