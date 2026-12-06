Someone changed the control plane settings of this cluster, and a CIS benchmark run now reports failures for the API server and the kubelet. Run the benchmark with [kube-bench](https://github.com/aquasecurity/kube-bench), find the failing checks in sections 1.2 (API server) and 4.2 (kubelet), and fix them.

The [CIS Kubernetes Benchmark](https://www.cisecurity.org/benchmark/kubernetes) lists settings for the control plane and the nodes, each with a check id such as `1.2.5`. kube-bench runs those checks on a node and prints `[PASS]`, `[FAIL]` or `[WARN]` for each, followed by a remediation per finding. This cluster is k3s, so use the benchmark for k3s:

```bash
kube-bench run --benchmark k3s-cis-1.9 --targets master,node
```

- Every check in sections 1.2 and 4.2 that fails because of a flag in the k3s config passes again.
- The API server and the kubelet run with the fixed settings.

Check 1.2.26 fails on every lab: k3s keeps its data in SQLite, not in etcd, so there is no `--etcd-cafile`. Leave it, and leave the sections outside 1.2 and 4.2.

On this cluster, k3s runs the API server and the kubelet in one process. Their flags go into `/etc/rancher/k3s/config.yaml` under `kube-apiserver-arg` and `kubelet-arg`, and `systemctl restart k3s` applies them. On a kubeadm cluster, like the one in the exam, API server flags live in `/etc/kubernetes/manifests/kube-apiserver.yaml` and kubelet settings in `/var/lib/kubelet/config.yaml`. There `kube-bench run --targets master,node` picks a CIS benchmark from the cluster's Kubernetes version, or you name one with `--benchmark`, such as `cis-1.12`.
