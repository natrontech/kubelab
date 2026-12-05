```bash
mkdir -p ~/exercise/kustomize-{{app}}/overlays/{{env}}
cat > ~/exercise/kustomize-{{app}}/overlays/{{env}}/kustomization.yaml <<'YAML'
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - ../../base
namespace: kustomize-{{env}}
namePrefix: {{env}}-
labels:
  - pairs:
      env: {{env}}
replicas:
  - name: {{app}}
    count: {{replicas}}
YAML
kubectl kustomize ~/exercise/kustomize-{{app}}/overlays/{{env}}
kubectl apply -k ~/exercise/kustomize-{{app}}/overlays/{{env}}
```

`resources: [../../base]` pulls in everything the base renders. Each field then transforms all objects of the overlay:

- `namespace` sets `metadata.namespace` on every namespaced object.
- `namePrefix` renames every object. Kustomize also updates references to the renamed objects.
- `labels` adds the label to every object. Without `includeSelectors: true` it leaves selectors alone, so the Service still finds the pods. The older `commonLabels` field also changes selectors and is deprecated.
- `replicas` matches the Deployment by its name in the base, before the prefix.

`kubectl kustomize` prints the result, so you can review it before you apply. The base stays generic, and a second overlay such as `overlays/prod` can reuse it with other values.
