Protect the database Pods with a NetworkPolicy. Only web Pods may connect to the database port, and all other incoming traffic to the database is blocked. The namespace `database` already runs three Pods to test with: `db` (label `type=database`), `web` (label `type=web`) and `other` (label `type=other`).

- Name: `db-access`
- Namespace: `database`
- The policy applies to Pods with the label `type=database`.
- Allow incoming TCP traffic on port `3306` from Pods with the label `type=web`.
- Block all other incoming traffic to the `type=database` Pods.
