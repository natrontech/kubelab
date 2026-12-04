Create a Deployment that keeps only a short rollout history.

- Name: `sun`
- Namespace: `summer` (it already exists)
- Image: `httpd:2.4-alpine`
- Replicas: `2`, all running
- Kubernetes keeps at most 4 old revisions of the Deployment for rollbacks.
