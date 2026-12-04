Someone updated the Deployment `myapp` in the namespace `api`, and now the application is down. Roll the Deployment back to its previous revision.

- Deployment: `myapp`
- Namespace: `api`
- After the rollback, both replicas run the image of the previous revision and are ready.

**Bonus:** Find out what went wrong with the update.
