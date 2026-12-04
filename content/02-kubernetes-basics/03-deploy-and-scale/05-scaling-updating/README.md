Scale the Deployment `hot` down and roll out a newer nginx version.

- Namespace: `summer`
- Deployment: `hot`, do not delete or recreate it
- Replicas: `3`
- Image: update from `nginx:1.28-alpine` to `nginx:1.29-alpine` with a rolling update
- The rollout must finish with all 3 pods ready.

A rollout can fail. Find out how to go back to the previous revision, too.
