Create a Deployment that keeps only a short rollout history. Read more in [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#revision-history-limit).

- Name: `{{app}}`
- Namespace: `{{ns}}` (it already exists)
- Image: `httpd:2.4-alpine`
- Replicas: `{{replicas}}`, all running
- Kubernetes keeps at most {{limit}} old revisions of the Deployment for rollbacks.
