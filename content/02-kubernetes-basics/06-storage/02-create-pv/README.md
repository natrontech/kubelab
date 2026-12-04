Create a PersistentVolume that gives access to the `/var/log` directory of the node.

- Name: `my-logs`
- Capacity: `1Gi`
- Access mode: `ReadWriteMany`
- Reclaim policy: `Retain`
- Type: `hostPath`, path `/var/log`
