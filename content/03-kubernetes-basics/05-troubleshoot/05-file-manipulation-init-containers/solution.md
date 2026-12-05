```bash
kubectl logs {{pod}} -n {{ns}} -c process-file
kubectl get pod {{pod}} -n {{ns}} -o yaml > {{pod}}.yaml
# In {{pod}}.yaml, change /data-dir/wrong-data.txt to /data-dir/data.txt
kubectl replace --force -f {{pod}}.yaml
kubectl logs {{pod}} -n {{ns}} -c process-file
```

Init containers run to completion before the main containers start, and both share the `emptyDir` volume. The init container wrote `wrong-data.txt`, but the main container reads `data.txt`. Container commands are immutable, so `kubectl replace --force` deletes the pod and creates it again with the fixed path.
