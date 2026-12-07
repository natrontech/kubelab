Run nginx in a pod and publish it under its own host name: a [Service](https://kubernetes.io/docs/concepts/services-networking/service/) in front of the pod, and an [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/) that routes the host to the Service.

- Namespace: `{{ns}}`
- Pod: any name, image `nginx:1.29-alpine`, listening on port `80`
- Service: name `{{svc}}`, port `80`, sends traffic to the pod
- Ingress: name `{{svc}}`, class `traefik`, routes every path of the host `{{ns}}.kubelab.local` to the Service `{{svc}}` on port 80. Other host names do not reach it.

The Ingress controller, Traefik, listens on port 80 of the node. Test your rule from the terminal:

```bash
curl -H 'Host: {{ns}}.kubelab.local' http://localhost/
```
