Find out which network plugin gives the pods on this node their addresses, and from which range.

The kubelet does not wire up pod networking itself. For each new pod it calls the plugins named in a [CNI](https://kubernetes.io/docs/concepts/extend-kubernetes/compute-storage-net/network-plugins/) configuration file on the node. The first plugin in the list creates the pod's interface and assigns its IP. Each node owns a slice of the cluster's pod network, its pod CIDR, and the plugin picks pod IPs from that slice.

Write four lines to `~/exercise/cni.txt`:

1. The type of the first plugin in the node's CNI configuration.
2. The name of the network that configuration defines.
3. The pod CIDR of the node `kubelab`.
4. The IP of the pod `{{app}}` in `{{ns}}`.
