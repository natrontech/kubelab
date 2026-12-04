`helm get values my-blog -n blog` shows the values that were set at install time. Be careful: `helm upgrade` with `--set` or `--values` starts again from the chart defaults and drops those values, unless you tell it otherwise.
---
You have two options. Pass `--reuse-values` to `helm upgrade`, or save the current values with `helm get values my-blog -n blog -o yaml > values.yaml`, add the new values and pass the file with `--values`.
---
```bash
helm upgrade my-blog oci://ghcr.io/stefanprodan/charts/podinfo --version 6.16.0 -n blog \
  --reuse-values --set image.tag=6.17.0 --set replicaCount=2
```
