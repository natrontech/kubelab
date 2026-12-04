Create a ServiceAccount and run a Pod with it, so that the Pod uses this identity instead of the `default` ServiceAccount.

- ServiceAccount: `bird` in the namespace `sky`
- Pod: `fly` in the namespace `sky`
- Image: `nginx:1.29-alpine`
- The Pod runs as the ServiceAccount `bird`.
