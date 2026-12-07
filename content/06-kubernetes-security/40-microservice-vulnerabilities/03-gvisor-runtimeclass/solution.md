```yaml
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: {{rc}}
handler: runsc
```

```bash
kubectl -n sandbox-{{app}} patch deployment {{app}} -p '{"spec":{"template":{"spec":{"runtimeClassName":"{{rc}}"}}}}'
kubectl -n sandbox-{{app}} rollout status deployment {{app}}
kubectl -n sandbox-{{app}} exec deploy/{{app}} -- dmesg
```

`dmesg` prints gVisor's boot messages, starting with `Starting gVisor...`, and `uname -r` reports a made-up kernel version. In a normal container, `dmesg` either fails for lack of permission or shows the node's kernel log.

A RuntimeClass is a cluster-scoped name for a handler that the container runtime knows. The kubelet passes the handler to containerd, and containerd looks it up in its config. Here k3s reads `/var/lib/rancher/k3s/agent/etc/containerd/config-v3.toml.d/10-runsc.toml`, which maps `runsc` to the shim `io.containerd.runsc.v1`. On a kubeadm node the same entry goes into `/etc/containerd/config.toml`, followed by `systemctl restart containerd`. If the handler name in the RuntimeClass does not exist in containerd, the pods stay in `ContainerCreating` with an event like `no runtime for "runsc" is configured`.

`runtimeClassName` belongs in the pod spec, so a Deployment needs it in `spec.template.spec`. A change there rolls out new pods, and the old ones keep running on the normal runtime until they are replaced.

gVisor costs memory and makes system calls slower. Use it for workloads that run code or parse input you do not trust, not for everything. Some apps need system calls that gVisor does not implement yet.
