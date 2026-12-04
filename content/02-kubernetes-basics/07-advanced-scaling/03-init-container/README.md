Add an init container to the Deployment `myapp` so that its Pods start only once the database answers. The namespace `myapp` already runs a PostgreSQL Pod behind the Service `postgres`, and the Deployment `myapp` with an nginx container.

- Deployment: `myapp` in the namespace `myapp`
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
