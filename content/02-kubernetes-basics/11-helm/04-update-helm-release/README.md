Upgrade a Helm release with new values and keep the values it already has. The release `my-blog` in the namespace `blog` was installed from the chart `oci://ghcr.io/stefanprodan/charts/podinfo`, version `6.16.0`, with a few custom values.

- Release: `my-blog`
- Namespace: `blog`
- Set the image tag (`image.tag`) to `6.17.0`.
- Set the replica count (`replicaCount`) to `2`.
- Keep all values that were set at install time.
