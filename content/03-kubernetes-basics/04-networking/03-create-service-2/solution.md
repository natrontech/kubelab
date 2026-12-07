```bash
kubectl run web -n {{ns}} --image=nginx:1.29-alpine --port=80
kubectl expose pod web -n {{ns}} --name={{svc}} --port=80
kubectl create ingress {{svc}} -n {{ns}} --class=traefik --rule='{{ns}}.kubelab.local/*={{svc}}:80'
curl -H 'Host: {{ns}}.kubelab.local' http://localhost/
```

`kubectl run` gives the pod the label `run=web`, and `kubectl expose` uses that label as the selector of the Service. The Ingress controller, Traefik, receives the request on port 80 of the node, matches the host `{{ns}}.kubelab.local` and forwards it to the Service `{{svc}}`.

The rule `{{ns}}.kubelab.local/*={{svc}}:80` becomes this Ingress:

```yaml
spec:
  ingressClassName: traefik
  rules:
  - host: {{ns}}.kubelab.local
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: {{svc}}
            port:
              number: 80
```

`pathType: Prefix` with `/` matches every path. Without the `*`, kubectl writes `pathType: Exact`, and only `/` itself reaches nginx. A rule without a host matches every host name, so any name that points at the node would reach the Service.
