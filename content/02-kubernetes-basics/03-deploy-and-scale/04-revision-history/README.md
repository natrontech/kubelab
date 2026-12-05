Create a Deployment that keeps only a short rollout history.

- Name: `{{app}}`
- Namespace: `{{ns}}` (it already exists)
- Image: `httpd:2.4-alpine`
- Replicas: `{{replicas}}`, all running
- Kubernetes keeps at most {{limit}} old revisions of the Deployment for rollbacks.
