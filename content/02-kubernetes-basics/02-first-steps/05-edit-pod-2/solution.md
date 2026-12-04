```bash
kubectl get pod frontend -n social -o yaml > frontend.yaml
# change "name: part1" to "name: frontend-p1" under spec.containers
sed -i 's/name: part1$/name: frontend-p1/' frontend.yaml
kubectl replace --force -f frontend.yaml
```

Container names are part of the immutable pod spec, so an edit is rejected. Exporting the live pod keeps every label and the image. `replace --force` deletes the old pod and creates a new one from the file. The status fields in the export are ignored on create.
