```bash
conf=/var/lib/rancher/k3s/agent/etc/cni/net.d/10-flannel.conflist
cat $conf
{
  jq -r '.plugins[0].type' $conf
  jq -r .name $conf
  kubectl get node kubelab -o jsonpath='{.spec.podCIDR}'; echo
  kubectl get pod -n {{ns}} {{app}} -o jsonpath='{.status.podIP}'; echo
} > ~/exercise/cni.txt
```

The kubelet reads the first file in the CNI configuration directory, sorted by name. A `.conflist` holds a chain of plugins. Here the chain is `flannel`, then `portmap` for `hostPort` and `bandwidth` for traffic shaping. The plugin binaries live next to it, in `/var/lib/rancher/k3s/data/current/bin` on k3s and `/opt/cni/bin` on kubeadm.

flannel is the main plugin. It creates a bridge on the node (the network `cbr0`) and hands out addresses from the node's pod CIDR. The controller manager assigns that CIDR when the node joins, from the cluster CIDR `10.42.0.0/16` on k3s. The pod IP falls inside it.

On a kubeadm cluster you install the CNI plugin yourself after `kubeadm init`, for example Calico or Cilium. Until you do, nodes stay `NotReady` and pods stay in `ContainerCreating`. If pods on one node get no IP, check that directory, the plugin's pods in `kube-system` and the kubelet log for `failed to setup network`.
