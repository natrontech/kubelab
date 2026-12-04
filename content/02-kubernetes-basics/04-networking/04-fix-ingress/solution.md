```bash
kubectl patch ingress hello -n dev4 --type=json -p '[
  {"op": "replace", "path": "/spec/rules/0/http/paths/0/backend/service/name", "value": "backend"},
  {"op": "replace", "path": "/spec/rules/0/http/paths/0/backend/service/port/number", "value": 8080}
]'
curl -H 'Host: dev4.kubelab.local' http://localhost/
```

The Ingress had two mistakes: it named the Service `bckend` instead of `backend`, and it used port `80` instead of the Service port `8080`. An Ingress backend always refers to the port of the Service, not the port of the container. You can make the same changes with `kubectl edit ingress hello -n dev4`.
