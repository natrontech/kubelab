Create a [Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) that runs {{replicas}} copies of Redis.

- Name: `{{app}}`
- Namespace: `{{ns}}` (it already exists)
- Image: `redis:8.2-alpine`
- Replicas: `{{replicas}}`, all running
