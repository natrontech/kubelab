Upgrade a Helm release with new values and keep the values it already has. The release `my-{{site}}` in the namespace `helm-{{site}}` was installed from the chart `oci://ghcr.io/stefanprodan/charts/podinfo`, version `6.16.0`, with a few custom values. Read more in [helm upgrade](https://helm.sh/docs/helm/helm_upgrade/).

- Release: `my-{{site}}`
- Namespace: `helm-{{site}}`
- Set the image tag (`image.tag`) to `6.17.0`.
- Set the replica count (`replicaCount`) to `{{replicas}}`.
- Keep all values that were set at install time.
