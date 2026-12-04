Create a pod whose container cannot use more than a fixed amount of memory and CPU. Limits protect the other workloads on a node from one hungry container.

## Requirements

- Pod name: `hungry-server`
- Namespace: `app3` (it exists already)
- Image: `nginx:1.29-alpine`
- Memory limit: `500Mi`
- CPU limit: `500m`
- The pod is running.
