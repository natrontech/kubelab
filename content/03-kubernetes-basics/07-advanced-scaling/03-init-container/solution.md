Save the new part of the Deployment as `init-patch.yaml`:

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

```bash
kubectl patch deployment {{app}} -n {{ns}} --patch-file init-patch.yaml
kubectl rollout status deployment {{app}} -n {{ns}}
```

The patch merges the init container into the Pod template and keeps the nginx container. Kubernetes runs init containers to completion before it starts the app containers, so nginx starts only after `pg_isready` reports that PostgreSQL accepts connections.
