Run nginx in a pod and give it a [Service](https://kubernetes.io/docs/concepts/services-networking/service/), so that the existing Ingress can reach it.

- Namespace: `{{ns}}`
- Pod: any name, image `nginx:1.29-alpine`, listening on port `80`
- Service: name `{{svc}}`, port `80`, sends traffic to the pod

The Ingress in `{{ns}}` already routes the host `{{ns}}.kubelab.local` to the Service `{{svc}}`. Test it from the terminal:

```bash
curl -H 'Host: {{ns}}.kubelab.local' http://localhost/
```
