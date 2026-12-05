Create a pod whose container cannot use more than a fixed amount of memory and CPU. Limits protect the other workloads on a node from one hungry container.

## Requirements

- Pod name: `{{pod}}`
- Namespace: `{{ns}}` (it exists already)
- Image: `nginx:1.29-alpine`
- Memory limit: `{{memory}}`
- CPU limit: `{{cpu}}`
- The pod is running.
