```bash
kubectl patch ingress hello -n {{ns}} --type=json -p '[
  {"op": "replace", "path": "/spec/rules/0/http/paths/0/backend/service/name", "value": "backend"},
  {"op": "replace", "path": "/spec/rules/0/http/paths/0/backend/service/port/number", "value": {{port}}}
]'
curl -H 'Host: {{ns}}.kubelab.local' http://localhost/
```

The Ingress had two mistakes: it named the Service `bckend` instead of `backend`, and it used port `80` instead of the Service port `{{port}}`. An Ingress backend always refers to the port of the Service, not the port of the container. You can make the same changes with `kubectl edit ingress hello -n {{ns}}`.
