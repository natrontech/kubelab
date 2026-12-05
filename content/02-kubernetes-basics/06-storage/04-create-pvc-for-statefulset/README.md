Give the pod of the StatefulSet `{{sts}}` its own persistent volume.

- Namespace: `{{ns}}`
- StatefulSet: `{{sts}}`, 1 replica
- Use `volumeClaimTemplates`, not `volumes`: name `data`, storage class `local-path`, size `{{size}}Gi`, access mode `ReadWriteOnce`
- Mount the volume at `/data` in the container `nginx`.

See the [StatefulSet documentation](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/).
