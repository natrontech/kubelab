```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: {{policy}}
  namespace: metadata-{{app}}
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
  - to:
    - ipBlock:
        cidr: 0.0.0.0/0
        except: [169.254.169.254/32]
```

```bash
kubectl apply -f {{policy}}.yaml
kubectl -n metadata-{{app}} exec worker -- wget -qO- -T 3 http://{{app}}-api/
```

A NetworkPolicy lists what is allowed, so you cannot write "deny 169.254.169.254" directly. Instead, the empty `podSelector` isolates every pod in the namespace for egress, and the single rule allows every IPv4 address except the metadata endpoint. The rule has no `ports`, so it covers every port and protocol.

DNS and the Service keep working because `0.0.0.0/0` also contains the cluster's pod and Service ranges. kube-proxy translates the Service IP to a pod IP before the policy sees the packet, and that pod IP is in the allowed range too. Not every network plugin matches pod IPs with an `ipBlock`. Cilium, for example, applies `ipBlock` only to addresses outside the cluster. There you add a second egress rule for DNS with a `namespaceSelector` and a `podSelector`.

NetworkPolicies add up: if any policy that selects a pod allows a destination, the pod reaches it. A second policy with an empty `to`, or with `0.0.0.0/0` and no `except`, would open the endpoint again. Keep that in mind when other teams add policies to the namespace later.

The policy only protects the namespace it lives in. To protect the whole cluster, every namespace needs one, or you use a cluster-wide policy of your network plugin, such as Cilium's `CiliumClusterwideNetworkPolicy` or Calico's `GlobalNetworkPolicy`. Cloud providers add their own guard rails too, such as IMDSv2 with a hop limit of 1 on AWS, which stops pods behind an extra network hop from getting a token.

On a dual-stack cluster, `0.0.0.0/0` covers IPv4 only. A network plugin that enforces policies for IPv6 then blocks all IPv6 egress. Add a second peer with `ipBlock: {cidr: '::/0'}` to keep it. AWS also serves its metadata endpoint at `fd00:ec2::254` on some instances: put that address in an `except` of the IPv6 block there.
