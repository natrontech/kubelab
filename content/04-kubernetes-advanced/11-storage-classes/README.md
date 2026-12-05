A StorageClass tells Kubernetes how to create a volume when a PersistentVolumeClaim asks for one. It names the provisioner that makes the volume, what happens to the volume when the claim is deleted, and when the volume is bound. k3s ships one class, `local-path`, which creates volumes in a directory on the node.

## You will learn how to
- Create a StorageClass with a reclaim policy and a binding mode
- Make a StorageClass the cluster default
