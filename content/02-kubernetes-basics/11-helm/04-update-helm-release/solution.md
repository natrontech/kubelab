```bash
helm get values my-{{site}} -n helm-{{site}}
helm upgrade my-{{site}} oci://ghcr.io/stefanprodan/charts/podinfo --version 6.16.0 -n helm-{{site}} \
  --reuse-values --set image.tag=6.17.0 --set replicaCount={{replicas}}
```

With a values file instead:

```bash
helm get values my-{{site}} -n helm-{{site}} -o yaml > values.yaml
# add "replicaCount: {{replicas}}" and "image: {tag: 6.17.0}" to values.yaml
helm upgrade my-{{site}} oci://ghcr.io/stefanprodan/charts/podinfo --version 6.16.0 -n helm-{{site}} --values values.yaml
```

When you pass `--set` or `--values`, `helm upgrade` computes the values from the chart defaults plus what you pass now. `--reuse-values` starts from the values of the last revision instead, so `ui.message` and `ui.color` stay. A values file under version control is the safer habit for real releases.
