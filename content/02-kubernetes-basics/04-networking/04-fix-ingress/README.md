The Ingress in the `dev4` namespace does not work. Fix it so that it returns the nginx welcome page.

- Namespace: `dev4`
- Fix the Ingress `hello`. Do not change the Deployment or the Service.
- This command must return the nginx page:

```bash
curl -H 'Host: dev4.kubelab.local' http://localhost/
```
