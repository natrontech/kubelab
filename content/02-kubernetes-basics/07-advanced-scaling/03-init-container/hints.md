Init containers go into the Pod template of the Deployment, in a list next to `containers` called `initContainers`. Changing the template makes the Deployment replace its Pods.
---
You have three ways to change the Deployment:

- `kubectl edit deployment myapp -n myapp`
- Save it with `kubectl get deployment myapp -n myapp -o yaml > myapp.yaml`, edit the file and `kubectl apply -f myapp.yaml`
- `kubectl patch deployment myapp -n myapp --patch-file <file>` with only the new part
---
The new part of the Deployment looks like this. Watch the indentation: `initContainers` sits at the same level as `containers`.

```yaml
spec:
  template:
    spec:
      initContainers:
      - name: wait-for-db
        image: postgres:17-alpine
        command:
        - /bin/sh
        - -c
        - |
          until pg_isready -h postgres -U myuser -d mydatabase; do
            echo "Waiting for the database to be available..."
            sleep 2
          done
```

Then check the logs of the init container: `kubectl logs -n myapp deploy/myapp -c wait-for-db`.
