```bash
cd ~/exercise/kustomize-{{app}}/overlays/prod
cat > resources.yaml <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{app}}
spec:
  template:
    spec:
      containers:
        - name: web
          resources:
            requests:
              cpu: {{cpu}}
            limits:
              memory: {{mem}}
YAML
cat >> kustomization.yaml <<'YAML'
patches:
  - path: resources.yaml
YAML
kubectl kustomize .
kubectl apply -k .
kubectl rollout status deployment/{{app}} -n kustomize-{{app}}
```

`resources.yaml` is a strategic merge patch. Kustomize finds the target by `kind` and `metadata.name`, then merges the patch into it. Containers are a list keyed by `name`, so the patch changes the container `web` and keeps its image and ports.

The same change also works as an inline JSON patch with a `target`:

```yaml
patches:
  - target:
      kind: Deployment
      name: {{app}}
    patch: |-
      - op: add
        path: /spec/template/spec/containers/0/resources
        value:
          requests: {cpu: {{cpu}}}
          limits: {memory: {{mem}}}
```

The resources are part of the pod template, so applying the overlay starts a rollout. Kubernetes sets the memory request to the limit, because the patch sets no memory request.
