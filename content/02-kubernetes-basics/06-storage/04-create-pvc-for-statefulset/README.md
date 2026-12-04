Give the pod of the StatefulSet `webservice` its own persistent volume.

- Namespace: `stateful-app`
- StatefulSet: `webservice`, 1 replica
- Use `volumeClaimTemplates`, not `volumes`: name `data`, storage class `local-path`, size `1Gi`, access mode `ReadWriteOnce`
- Mount the volume at `/data` in the container `nginx`.

See the [StatefulSet documentation](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/).
