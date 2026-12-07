Five policies: the default deny, DNS for everyone, and one policy per tier.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny
  namespace: netpol-{{app}}
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-dns
  namespace: netpol-{{app}}
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
  - to:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
      podSelector:
        matchLabels:
          k8s-app: kube-dns
    ports:
    - { protocol: UDP, port: 53 }
    - { protocol: TCP, port: 53 }
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: frontend
  namespace: netpol-{{app}}
spec:
  podSelector:
    matchLabels:
      tier: frontend
  policyTypes: [Egress]
  egress:
  - to:
    - podSelector:
        matchLabels:
          tier: backend
    ports:
    - { protocol: TCP, port: {{apiPort}} }
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: backend
  namespace: netpol-{{app}}
spec:
  podSelector:
    matchLabels:
      tier: backend
  policyTypes: [Ingress, Egress]
  ingress:
  - from:
    - podSelector:
        matchLabels:
          tier: frontend
    ports:
    - { protocol: TCP, port: {{apiPort}} }
  egress:
  - to:
    - podSelector:
        matchLabels:
          tier: db
    ports:
    - { protocol: TCP, port: {{dbPort}} }
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db
  namespace: netpol-{{app}}
spec:
  podSelector:
    matchLabels:
      tier: db
  policyTypes: [Ingress]
  ingress:
  - from:
    - podSelector:
        matchLabels:
          tier: backend
    ports:
    - { protocol: TCP, port: {{dbPort}} }
```

```bash
kubectl apply -f policies.yaml
kubectl -n netpol-{{app}} exec frontend -- nc -z -w 2 backend {{apiPort}}   # open
kubectl -n netpol-{{app}} exec backend -- nc -z -w 2 db {{dbPort}}          # open
kubectl -n netpol-{{app}} exec frontend -- nc -z -w 2 db {{dbPort}}         # times out
```

`podSelector: {}` selects every pod in the namespace. With both policy types and no rules, `default-deny` isolates every pod in both directions. Policies only ever add allowed traffic, so the order you apply them in does not matter, and no later policy can deny something another one allows.

A connection between two isolated pods needs two rules: `egress` on the client and `ingress` on the server. Without the `egress` rule in `frontend`, the packet never leaves the pod. Without the `ingress` rule in `backend`, it never gets in. The reply needs no rule: policies allow the return traffic of an allowed connection.

The DNS rule puts `namespaceSelector` and `podSelector` into one `to` entry, so a peer must match both: the CoreDNS pods in `kube-system`. As two separate entries (two dashes), the rule would allow every pod in `kube-system` and every pod in `netpol-{{app}}` on port 53. The label `kubernetes.io/metadata.name` is set on every namespace by the API server. DNS uses TCP for large answers, so allow both protocols.

The names `backend` and `db` work in `nc` because the pods can reach the cluster DNS. The connection itself goes to the Service IP, and kube-proxy translates it to the pod IP before the policy is checked. That is why the rules select pods, never Services.

Two shortcuts look right in `kubectl get networkpolicy` and open the network again. `egress: [{}]` is one rule with no restriction: the pod may send anything anywhere. A DNS rule with `ports` but no `to` lets the pod reach port 53 on every address, inside and outside the cluster, which is a classic exfiltration path. The test pod in `netpol-{{app}}-outside` listens on 53 and 443 and catches both.
