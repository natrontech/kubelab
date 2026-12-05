Create a [PersistentVolume](https://kubernetes.io/docs/concepts/storage/persistent-volumes/) that gives access to the `/var/log` directory of the node.

- Name: `{{pv}}`
- Capacity: `{{size}}Gi`
- Access mode: `ReadWriteMany`
- Reclaim policy: `Retain`
- Type: `hostPath`, path `/var/log`
