Scale the Deployment `{{app}}` down and roll out a newer nginx version. Read more in [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/).

- Namespace: `{{ns}}`
- Deployment: `{{app}}`, do not delete or recreate it
- Replicas: `{{replicas}}`
- Image: update from `nginx:1.28-alpine` to `nginx:1.29-alpine` with a rolling update
- The rollout must finish with all {{replicas}} pods ready.

A rollout can fail. Find out how to go back to the previous revision, too.
