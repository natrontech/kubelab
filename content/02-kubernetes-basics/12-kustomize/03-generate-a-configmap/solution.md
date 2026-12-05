```bash
cd ~/exercise/kustomize-{{app}}
cat > kustomization.yaml <<'YAML'
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: kustomize-{{app}}
resources:
  - deployment.yaml
  - service.yaml
configMapGenerator:
  - name: {{app}}-page
    files:
      - index.html
YAML
kubectl kustomize .
kubectl apply -k .
kubectl rollout status deployment/{{app}} -n kustomize-{{app}}
```

The generator reads `index.html` and creates a ConfigMap with the key `index.html`. Its name is `{{app}}-page` plus a hash of the content. Kustomize replaces `{{app}}-page` in the Deployment's volume with that name, so the pod template changes and the Deployment starts new pods. They mount the new ConfigMap and serve `{{msg}}`.

`configmap.yaml` leaves `resources`. If it stays, Kustomize stops with an error: a generator takes over a ConfigMap of the same name only with `behavior: merge` or `behavior: replace`.

Edit `index.html` again and run `kubectl apply -k .` to see a second hash and a second rollout. Without the hash, Kubernetes updates a mounted ConfigMap in place after a minute or so, and environment variables from it change only when pods restart. The old ConfigMap `{{app}}-page` stays in the cluster until you delete it. `kubectl apply -k` does not prune objects.
