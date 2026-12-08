The pod `{{app}}` in `{{ns}}` has been Pending since it was created. Its claim `{{claim}}` asks for the StorageClass `{{sc}}`, and nobody created it.

Kubernetes does not ship storage drivers. A storage vendor writes a driver for the [Container Storage Interface](https://kubernetes.io/docs/concepts/storage/volumes/#csi) (CSI) and runs it in the cluster: a controller part that creates and deletes volumes, and a node part on every node that mounts them into pods. The driver registers itself with a `CSIDriver` object and with the kubelet of each node. A StorageClass connects claims to a driver through its `provisioner` field.

This cluster runs the CSI hostpath driver, which keeps each volume in a directory on the node. It is the reference driver of the Kubernetes storage group, used in tests and demos.

- Create the StorageClass `{{sc}}` with the CSI driver of this cluster as provisioner.
- Leave the claim and the pod as they are. They start on their own once the class exists.
- The volume of `{{claim}}` comes from the CSI driver, and `{{app}}` runs.
