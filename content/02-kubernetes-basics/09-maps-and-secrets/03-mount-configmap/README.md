Mount an existing ConfigMap as a volume, so that each key becomes a file in the container. The ConfigMap `{{cm}}` already exists in the namespace `{{ns}}`.

- Pod name: `{{pod}}`
- Namespace: `{{ns}}`
- Image: `nginx:1.29-alpine`
- Mount the ConfigMap `{{cm}}` at `/{{dir}}`.

When it works, `/{{dir}}/background` in the container contains `{{color}}`.
