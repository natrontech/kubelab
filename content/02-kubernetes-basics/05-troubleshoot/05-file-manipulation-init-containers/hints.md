Read the logs of both containers: `kubectl logs snow -n winter -c <container>`. Then compare their commands in `kubectl get pod snow -n winter -o yaml`.

---

The init container writes to a different file than the one the main container reads. You cannot change the commands of an existing pod. Export the pod to a file, fix the path and recreate the pod with `kubectl replace --force -f <file>`.

---

```bash
kubectl get pod snow -n winter -o yaml > snow.yaml
sed -i 's#/data-dir/wrong-data.txt#/data-dir/data.txt#' snow.yaml
kubectl replace --force -f snow.yaml
```
