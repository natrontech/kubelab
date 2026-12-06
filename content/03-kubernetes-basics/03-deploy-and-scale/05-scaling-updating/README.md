Scale the Deployment `{{app}}` down and roll out a newer nginx version. Read more in [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/).

- Namespace: `{{ns}}`
- Deployment: `{{app}}`, do not delete or recreate it
- Replicas: `{{replicas}}`
- Image: update from `nginx:1.28-alpine` to `nginx:1.29-alpine` with a rolling update
- The rollout must finish with all {{replicas}} pods ready.

A rollout can fail. Look up how `kubectl rollout undo` goes back to the previous revision, but do not run it here: the Deployment would end on `nginx:1.28-alpine` again.
