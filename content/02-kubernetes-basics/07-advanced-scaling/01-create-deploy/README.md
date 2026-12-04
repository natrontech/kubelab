Create a Deployment that stops all old Pods before it starts new ones during an update. This is the `Recreate` update strategy.

- Name: `appdata`
- Namespace: `world`
- Image: `httpd:2.4-alpine`
- Replicas: `2`
- Update strategy: `Recreate`
