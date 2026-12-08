Start with the symptom. The error from `wget` tells you which layer fails:

```bash
kubectl exec -n {{ns}} client -- wget -qO- -T 3 http://{{app}}
# wget: bad address '{{app}}'
```

"bad address" means the name did not resolve. The pod's DNS server is the Service `kube-dns` in `kube-system`. The policy `{{policy}}` selects every pod in `{{ns}}` and allows egress only to pods in `{{ns}}` on TCP port 80. That drops DNS queries. Add a second egress rule for port 53 to the CoreDNS pods:

```yaml
  - to:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
      podSelector:
        matchLabels:
          k8s-app: kube-dns
    ports:
    - protocol: UDP
      port: 53
    - protocol: TCP
      port: 53
```

The `namespaceSelector` and the `podSelector` sit in one list item, so both must match. A rule with only `ports` would allow port 53 to every address. Deleting the policy would open all egress.

Now the name resolves and `wget` times out instead. The Service sends traffic to the port in its endpoints:

```bash
kubectl describe service {{app}} -n {{ns}}
# TargetPort:  8080/TCP
# Endpoints:   10.42.0.15:8080,10.42.0.16:8080
```

nginx listens on 80. The policy only allows port 80, so the connection to 8080 never gets an answer. Fix the `targetPort`:

```bash
kubectl patch service {{app}} -n {{ns}} --type=json -p '[{"op": "replace", "path": "/spec/ports/0/targetPort", "value": 80}]'
```

A policy matches the pod port after the Service has translated the address, not the Service port. That is why the egress rule names port 80 of the pods, not the ClusterIP.
