Reawaken the sunken city: run a web app and a PostgreSQL database in the namespace `{{ns}}`, wire them together and lock the database down. The namespace already holds the ConfigMap `oracle-inscription`, the Secret `guardian-secret` and the PVC `database-artifact`. Read more in [Distribute Credentials Securely Using Secrets](https://kubernetes.io/docs/tasks/inject-data-application/distribute-credentials-secure/).

## The database of knowledge

- Deployment `db-backend` with the image `postgres:17-alpine`.
- Env `POSTGRES_USER` from key `username` and `POSTGRES_PASSWORD` from key `password` of the Secret `guardian-secret`.
- Every key of the ConfigMap `oracle-inscription` as an environment variable.
- The PVC `database-artifact` mounted at `/var/lib/postgresql/data`.
- Service `db-backend` on port `5432`.

## The web relic

- Deployment `web-app` with the image `nginx:1.29-alpine`.
- Env `DB_HOST` with the value `db-backend`.
- Env `DB_USERNAME` from key `username` and `DB_PASSWORD` from key `password` of the Secret `guardian-secret`.
- Service `web-service` on port `80`.

## The barrier

- NetworkPolicy `db-access-policy`: the `db-backend` pods accept traffic only from the `web-app` pods, on TCP port `5432`.

Both Deployments must be ready, and both Services must route to their pods.
