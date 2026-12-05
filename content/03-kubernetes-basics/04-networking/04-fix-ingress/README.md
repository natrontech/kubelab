The [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/) in the `{{ns}}` namespace does not work. Fix it so that it returns the nginx welcome page.

- Namespace: `{{ns}}`
- Fix the Ingress `hello`. Do not change the Deployment or the Service.
- This command must return the nginx page:

```bash
curl -H 'Host: {{ns}}.kubelab.local' http://localhost/
```
