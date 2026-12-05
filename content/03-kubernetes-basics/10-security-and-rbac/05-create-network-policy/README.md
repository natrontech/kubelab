Protect the database Pods with a [NetworkPolicy](https://kubernetes.io/docs/concepts/services-networking/network-policies/). Only web Pods may connect to the database port, and all other incoming traffic to the database is blocked. The namespace `{{ns}}` already runs three Pods to test with: `db` (label `type=database`), `web` (label `type=web`) and `other` (label `type=other`).

- Name: `{{policy}}`
- Namespace: `{{ns}}`
- The policy applies to Pods with the label `type=database`.
- Allow incoming TCP traffic on port `{{port}}` from Pods with the label `type=web`.
- Block all other incoming traffic to the `type=database` Pods.
