Mount an existing ConfigMap as a volume, so that each key becomes a file in the container. The ConfigMap `web-server-data` already exists in the namespace `pink`.

- Pod name: `simple-pod`
- Namespace: `pink`
- Image: `nginx:1.29-alpine`
- Mount the ConfigMap `web-server-data` at `/data`.

When it works, `/data/background` in the container contains `red`.
