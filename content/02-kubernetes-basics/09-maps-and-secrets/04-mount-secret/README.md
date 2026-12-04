Mount an existing Secret as a volume, so that each key becomes a file in the container. The Secret `web-server-secrets` already exists in the namespace `purple`. Inspect it first and find out which keys it has.

- Pod name: `simple-pod`
- Namespace: `purple`
- Image: `nginx:1.29-alpine`
- Mount the Secret `web-server-secrets` at `/secret`.

When it works, `/secret/username` in the container contains the decoded username.
