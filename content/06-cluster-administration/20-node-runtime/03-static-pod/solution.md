```bash
kubectl run {{app}} -n {{ns}} --image=nginx:1.29-alpine --port={{port}} \
  --dry-run=client -o yaml > /var/lib/rancher/k3s/agent/pod-manifests/{{app}}.yaml
kubectl get pods -n {{ns}}
```

`--dry-run=client -o yaml` prints the manifest without sending it to the API. The kubelet notices the new file within seconds, starts the pod and creates the mirror pod `{{app}}-kubelab`. The node name is part of the name, so static pods with the same file on several nodes do not collide.

The mirror pod carries the annotation `kubernetes.io/config.source: file`, and its owner is the node. Try to delete it:

```bash
kubectl delete pod -n {{ns}} {{app}}-kubelab
kubectl get pods -n {{ns}}
```

It comes back right away: the file is the source of truth. To change or stop a static pod, edit or remove the file. This is how you fix a broken API server on a kubeadm cluster: correct `/etc/kubernetes/manifests/kube-apiserver.yaml`, and the kubelet restarts it. While the API server is down, use `crictl ps -a` and `crictl logs` to see why it fails.

To find the directory on an unknown node, look at the kubelet:

```bash
ps aux | grep kubelet | grep -o 'pod-manifest-path=[^ ]*'
grep staticPodPath /var/lib/kubelet/config.yaml   # kubeadm
```

Remove the file when you are done, or the pod keeps running:

```bash
rm /var/lib/rancher/k3s/agent/pod-manifests/{{app}}.yaml
```
