The update strategy is part of the Deployment spec, in the field `.spec.strategy.type`. `kubectl create deployment` has no flag for it, so you need a manifest.
---
Let kubectl write the first draft of the manifest for you:

```bash
kubectl create deployment appdata --image=httpd:2.4-alpine --replicas=2 -n world --dry-run=client -o yaml > appdata.yaml
```

Then add the strategy and apply the file.
---
In `appdata.yaml`, replace `strategy: {}` with:

```yaml
  strategy:
    type: Recreate
```

Then run `kubectl apply -f appdata.yaml`.
