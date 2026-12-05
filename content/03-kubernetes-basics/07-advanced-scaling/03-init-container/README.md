Add an [init container](https://kubernetes.io/docs/concepts/workloads/pods/init-containers/) to the Deployment `{{app}}` so that its Pods start only once the database answers. The namespace `{{ns}}` already runs a PostgreSQL Pod behind the Service `postgres`, and the Deployment `{{app}}` with an nginx container.

- Deployment: `{{app}}` in the namespace `{{ns}}`
- Keep the existing nginx container as it is.
- Add this init container:

```yaml
name: wait-for-db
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
