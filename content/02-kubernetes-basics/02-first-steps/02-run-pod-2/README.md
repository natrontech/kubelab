Create a pod from a YAML manifest instead of a single command. Manifests are files you can review, version and apply again, so most real work uses them. Read more in [Pods](https://kubernetes.io/docs/concepts/workloads/pods/).

## Requirements

- Pod name: `{{pod}}`
- Namespace: `{{ns}}` (it exists already)
- Image: `redis:8.2-alpine`
- The pod is running.
