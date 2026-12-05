Someone updated the Deployment `{{app}}` in the namespace `{{ns}}`, and now the application is down. Roll the Deployment back to its previous revision. Read more in [kubectl rollout undo](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_rollout/kubectl_rollout_undo/).

- Deployment: `{{app}}`
- Namespace: `{{ns}}`
- After the rollback, both replicas run the image of the previous revision and are ready.

**Bonus:** Find out what went wrong with the update.
