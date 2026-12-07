Find out how the pods on this node get their network: which configuration sets it up, which plugin and bridge wire the pods in, and from which range their addresses come.

The kubelet does not wire up pod networking. It asks the container runtime for a pod sandbox, and the runtime (containerd here) calls the plugins named in a [CNI](https://kubernetes.io/docs/concepts/extend-kubernetes/compute-storage-net/network-plugins/) configuration file. The first plugin in the list creates the pod's interface and assigns its IP. Each node owns a slice of the cluster's pod network, its pod CIDR, and the plugin picks pod IPs from that slice.

Write five lines to `~/exercise/cni.txt`:

1. The directory the container runtime reads its CNI configuration from.
2. The type of the first plugin in the configuration there.
3. The Linux bridge on the node that the pod interfaces attach to.
4. The pod CIDR of the node `kubelab`.
5. The IP of the pod `{{app}}` in `{{ns}}`.
