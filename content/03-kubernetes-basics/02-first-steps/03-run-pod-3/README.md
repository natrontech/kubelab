Create a pod whose container cannot use more than a fixed amount of memory and CPU. Limits protect the other workloads on a node from one hungry container. Read more in [Resource Management for Pods and Containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/).

## Requirements

- Pod name: `{{pod}}`
- Namespace: `{{ns}}` (it exists already)
- Image: `nginx:1.29-alpine`
- Memory limit: `{{memory}}`
- CPU limit: `{{cpu}}`
- The pod is running.
