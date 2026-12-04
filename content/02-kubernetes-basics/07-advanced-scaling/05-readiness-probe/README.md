Create a Deployment whose Pods receive traffic only once nginx accepts TCP connections. A readiness probe tells Kubernetes when a container is ready.

- Name: `web`
- Namespace: `web-services`
- Image: `nginx:1.29-alpine`
- Replicas: `2`
- Readiness probe: TCP socket on port `80`, `initialDelaySeconds: 5`, `periodSeconds: 10`
