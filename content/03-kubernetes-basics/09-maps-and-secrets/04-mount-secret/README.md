Mount an existing Secret as a volume, so that each key becomes a file in the container. The Secret `{{secret}}` already exists in the namespace `{{ns}}`. Inspect it first and find out which keys it has. Read more in [Distribute Credentials Securely Using Secrets](https://kubernetes.io/docs/tasks/inject-data-application/distribute-credentials-secure/).

- Pod name: `{{pod}}`
- Namespace: `{{ns}}`
- Image: `nginx:1.29-alpine`
- Mount the Secret `{{secret}}` at `/{{dir}}`.

When it works, `/{{dir}}/username` in the container contains the decoded username.
