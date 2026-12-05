You want to run a pod with a memory limit of `400Mi` in the `{{ns}}` namespace, but Kubernetes rejects it. Find the cause, fix it and create the pod. Read more in [Limit Ranges](https://kubernetes.io/docs/concepts/policy/limit-range/).

- Namespace: `{{ns}}`
- Pod: `{{pod}}`, any image (for example `nginx:1.29-alpine`)
- Memory limit: `400Mi`
- The namespace has a memory policy. Change it, do not delete it.
