Run a Deployment only on nodes with a given label. A [`nodeSelector`](https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/#nodeselector) tells the scheduler which node labels a Pod needs.

- Name: `{{app}}`
- Namespace: `{{ns}}`
- Image: any image that keeps running, for example `nginx:1.29-alpine`
- The Pods run only on nodes with the label `kubernetes.io/os=linux`.
