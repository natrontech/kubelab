Create a Deployment whose Pods receive traffic only once nginx accepts TCP connections. A readiness probe tells Kubernetes when a container is ready.

- Name: `{{app}}`
- Namespace: `{{ns}}`
- Image: `nginx:1.29-alpine`
- Replicas: `{{replicas}}`
- Readiness probe: TCP socket on port `80`, `initialDelaySeconds: 5`, `periodSeconds: 10`
