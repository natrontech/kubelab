The pod `probe` in `{{client}}` must reach the pod `api` in `{{server}}` on TCP port {{port}}, but every connection fails. Find the address of `api`, test the connection, and fix what blocks it.

Every pod in a Kubernetes cluster gets its own IP address, and every pod can reach every other pod directly, across namespaces, without NAT. A [NetworkPolicy](https://kubernetes.io/docs/concepts/services-networking/network-policies/) changes that: once a policy selects a pod, only the traffic its rules allow gets in.

- Write the IP address of `api` to `/root/exercise/api-ip`.
- `probe` in `{{client}}` connects to `api` on port `{{port}}`.
- The NetworkPolicy `api-ingress` stays in place: the pod `scanner` in `{{server}}` must still not get in.
- Do not change the pods.
