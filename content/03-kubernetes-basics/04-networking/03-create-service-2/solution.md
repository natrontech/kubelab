```bash
kubectl run web -n {{ns}} --image=nginx:1.29-alpine --port=80
kubectl expose pod web -n {{ns}} --name={{svc}} --port=80
curl -H 'Host: {{ns}}.kubelab.local' http://localhost/
```

`kubectl run` gives the pod the label `run=web`, and `kubectl expose` uses that label as the selector of the Service. The Ingress controller (Traefik) receives the request on port 80 of the node, matches the host `{{ns}}.kubelab.local` and forwards it to the Service `{{svc}}`.
