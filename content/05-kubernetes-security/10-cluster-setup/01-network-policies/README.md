The namespace `netpol-{{app}}` runs a three-tier app without any NetworkPolicy, so every pod can reach every other pod and anything outside the cluster. Lock it down: deny all traffic by default, then allow only the connections the app needs.

A [NetworkPolicy](https://kubernetes.io/docs/concepts/services-networking/network-policies/) selects pods and lists the traffic they may receive (`ingress`) or send (`egress`). A pod that no policy selects accepts everything. The cluster's network plugin enforces the policies.

The namespace has three pods and two Services:

| Pod | Label | Listens on |
|---|---|---|
| `frontend` | `tier=frontend` | TCP 80 |
| `backend` | `tier=backend` | TCP {{apiPort}} (API), TCP 9090 (admin) |
| `db` | `tier=db` | TCP {{dbPort}} |

- A NetworkPolicy `default-deny` selects every pod in `netpol-{{app}}` and denies all ingress and egress. It has no rules of its own.
- Every pod may send DNS queries to the cluster DNS (the pods with `k8s-app=kube-dns` in `kube-system`), on port 53 over UDP and TCP.
- `frontend` may connect to `backend` on TCP port {{apiPort}}.
- `backend` may connect to `db` on TCP port {{dbPort}}.
- Nothing else is allowed: `frontend` cannot reach `db`, nobody reaches the admin port 9090, and no pod reaches anything outside the namespace except the cluster DNS. A test pod in `netpol-{{app}}-outside` listens on ports 53 and 443 to check that.

Test a path from inside a pod:

```bash
kubectl -n netpol-{{app}} exec frontend -- nc -z -w 2 backend {{apiPort}} && echo open
```
