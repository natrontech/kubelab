Run a Pod as a specific non-root user with a [security context](https://kubernetes.io/docs/tasks/configure-pod-container/security-context/). The image `nginxinc/nginx-unprivileged` already contains such a user. Find out its UID and set it explicitly.

- Pod name: `{{pod}}`
- Namespace: `{{ns}}`
- Image: `nginxinc/nginx-unprivileged:1.29-alpine`
- Set `runAsUser` to the UID of the nginx user in the image, at Pod or container level.
