Create a Deployment that stops all old Pods before it starts new ones during an update. This is the `Recreate` update strategy. Read more in [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#recreate-deployment).

- Name: `{{app}}`
- Namespace: `{{ns}}`
- Image: `httpd:2.4-alpine`
- Replicas: `{{replicas}}`
- Update strategy: `Recreate`
