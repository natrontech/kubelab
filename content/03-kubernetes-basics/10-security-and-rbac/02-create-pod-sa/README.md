Create a ServiceAccount and run a Pod with it, so that the Pod uses this identity instead of the `default` ServiceAccount. Read more in [Configure Service Accounts for Pods](https://kubernetes.io/docs/tasks/configure-pod-container/configure-service-account/).

- ServiceAccount: `{{sa}}` in the namespace `{{ns}}`
- Pod: `{{pod}}` in the namespace `{{ns}}`
- Image: `nginx:1.29-alpine`
- The Pod runs as the ServiceAccount `{{sa}}`.
