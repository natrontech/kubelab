Follow the symptom to its cause:

```bash
kubectl exec -n coredns-{{svc}} client -- cat /etc/resolv.conf      # nameserver 10.43.0.10
kubectl get service -n kube-system kube-dns                           # that is kube-dns
kubectl get pods -n kube-system -l k8s-app=kube-dns                   # CrashLoopBackOff
kubectl logs -n kube-system -l k8s-app=kube-dns                       # plugin/hosts: this plugin can only be used once per Server Block
kubectl get configmap -n kube-system coredns-custom -o yaml
```

Then move the host entry into a server block of its own and restart CoreDNS:

```bash
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: coredns-custom
  namespace: kube-system
data:
  {{corp}}.server: |
    {{corp}}:53 {
        hosts {
            10.20.30.{{octet}} registry.{{corp}}
        }
    }
YAML
kubectl -n kube-system rollout restart deployment coredns
kubectl -n kube-system rollout status deployment coredns
```

The k3s Corefile ends its main server block `.:53` with `import /etc/coredns/custom/*.override` and imports `*.server` after it. An `.override` key therefore adds plugins to the main block. That block already has a `hosts` plugin for the node names, and CoreDNS allows each plugin only once per server block. It refused to start, and with no running CoreDNS pod no name in the cluster resolved.

A `.server` key starts a new server block for the zone `{{corp}}`. CoreDNS sends each query to the block with the most specific zone, so `registry.{{corp}}` goes to the new block and everything else, including `cluster.local`, stays with the main one.

The restart matters for two reasons. The kubelet waits longer before each new start of a crashing container. It also copies a changed ConfigMap into a running pod only after a delay. A new pod reads the current ConfigMaps at once.

Leave the ConfigMap `coredns` alone: k3s writes its own Corefile back whenever it starts, and a change there is lost.
