Run nginx in a pod and give it a Service, so that the existing Ingress can reach it.

- Namespace: `dev3`
- Pod: any name, image `nginx:1.29-alpine`, listening on port `80`
- Service: name `webserver`, port `80`, sends traffic to the pod

The Ingress in `dev3` already routes the host `dev3.kubelab.local` to the Service `webserver`. Test it from the terminal:

```bash
curl -H 'Host: dev3.kubelab.local' http://localhost/
```
