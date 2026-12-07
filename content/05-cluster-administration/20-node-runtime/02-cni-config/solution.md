```bash
grep -A3 '\.cni\]' /var/lib/rancher/k3s/agent/etc/containerd/config.toml
dir=/var/lib/rancher/k3s/agent/etc/cni/net.d
cat $dir/10-flannel.conflist
ip link show type bridge
ip link show master cni0
{
  echo $dir
  jq -r '.plugins[0].type' $dir/10-flannel.conflist
  echo cni0
  kubectl get node kubelab -o jsonpath='{.spec.podCIDR}'; echo
  kubectl get pod -n {{ns}} {{app}} -o jsonpath='{.status.podIP}'; echo
} > ~/exercise/cni.txt
```

Since Kubernetes 1.24 the kubelet no longer runs CNI plugins. It asks containerd for a pod sandbox through the CRI, and containerd's CRI plugin calls CNI. Its `cni` section names two places: `conf_dir` for the configuration and `bin_dirs` for the plugin binaries. On k3s they are `/var/lib/rancher/k3s/agent/etc/cni/net.d` and `/var/lib/rancher/k3s/data/cni`. On kubeadm with containerd they default to `/etc/cni/net.d` and `/opt/cni/bin`.

containerd reads the first file in `conf_dir`, sorted by name. A `.conflist` holds a chain of plugins. Here the chain is `flannel`, then `portmap` for `hostPort` and `bandwidth` for traffic shaping.

flannel is the main plugin. It reads the node's subnet from `/run/flannel/subnet.env` and hands the work to the `bridge` plugin. That plugin creates the Linux bridge `cni0` and plugs one end of a veth pair into it for each pod. `ip link show master cni0` lists those veth ends. The configuration's `name`, `cbr0`, only names the network: no interface has that name.

The pod IPs come from the node's pod CIDR. The controller manager assigns it when the node joins, from the cluster CIDR `10.42.0.0/16` on k3s. The pod IP falls inside it.

On a kubeadm cluster you install the CNI plugin yourself after `kubeadm init`, for example Calico or Cilium. Until you do, nodes stay `NotReady` and pods stay in `ContainerCreating`. If pods on one node get no IP, check the configuration directory, the plugin's pods in `kube-system` and the containerd and kubelet logs for `failed to setup network`.
