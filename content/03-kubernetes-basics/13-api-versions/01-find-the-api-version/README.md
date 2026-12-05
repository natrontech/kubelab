Find the `apiVersion` this cluster serves for three kinds and write them into `~/exercise/api-versions.yaml`.

Every manifest starts with `apiVersion: <group>/<version>`. Kinds in the core group, such as Pod, only have a version: `v1`. When an API graduates or an old version is [removed](https://kubernetes.io/docs/reference/using-api/deprecation-guide/), the apiVersion in your manifests has to change. Ask the cluster instead of guessing.

- `{{kindA}}`
- `{{kindB}}`
- `{{kindC}}`

Fill in the empty values in the file, for example `Deployment: apps/v1`. Use the version the cluster prefers, the one `kubectl api-resources` and `kubectl explain` show.
