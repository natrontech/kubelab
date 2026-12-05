A StorageClass tells Kubernetes how to create a volume when a PersistentVolumeClaim asks for one: which provisioner makes it, what happens to it when the claim is deleted and when it is bound. k3s ships one class, `local-path`, which creates volumes in a directory on the node.

## You will learn how to
- Create a StorageClass with a reclaim policy and a binding mode
- Make a StorageClass the cluster default
