Create a ServiceAccount and run a Pod with it, so that the Pod uses this identity instead of the `default` ServiceAccount.

- ServiceAccount: `{{sa}}` in the namespace `{{ns}}`
- Pod: `{{pod}}` in the namespace `{{ns}}`
- Image: `nginx:1.29-alpine`
- The Pod runs as the ServiceAccount `{{sa}}`.
