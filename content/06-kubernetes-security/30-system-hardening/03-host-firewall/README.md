Close TCP port {{port}} on the node `kubelab` to everyone except the node itself with an [nftables](https://wiki.nftables.org/wiki-nftables/index.php/Quick_reference-nftables_in_10_minutes) rule, and leave the service behind it as it is.

The port belongs to `{{agent}}`, a service that only programs on the node use. It listens on every address of the node, so any pod in the cluster can connect to it, and so can anyone who reaches the node.

- Programs on the node still reach `{{agent}}` at `127.0.0.1:{{port}}`.
- Pods cannot connect to port {{port}} on any address of the node, IPv4 or IPv6.
- Your rules live in their own nftables table named `{{table}}`.
- The cluster keeps working: pods still reach the API server and cluster DNS.

k3s, kube-proxy and flannel keep their own rules in nftables, through `iptables`. Leave those tables alone: `nft flush ruleset` deletes them. Several tables can hook into the same path, and a packet that any of them drops is gone. So a chain with `policy drop` blocks the API server, the kubelet and DNS along with everything else. It also cuts off this terminal, which reaches you over the node's network. If that happens, stop the lab and choose **Start fresh**.

To test from a pod, use the pod `probe` in the namespace `fw-{{table}}`. It has `nc`, and `kubectl describe node kubelab` lists the node's addresses:

```bash
kubectl -n fw-{{table}} exec probe -- nc -z -w 2 <node address> {{port}}
```
