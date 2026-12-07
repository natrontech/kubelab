Pods in `metadata-{{app}}` can reach the cloud metadata endpoint `169.254.169.254`. Block it for every pod in the namespace with the NetworkPolicy `{{policy}}`, and keep all other egress working.

Cloud providers serve each VM its own [instance metadata](https://kubernetes.io/docs/tasks/administer-cluster/securing-a-cluster/#restricting-cloud-metadata-api-access) at `http://169.254.169.254`. On many clouds that includes the node's credentials: an IAM role on AWS, a service account token on Google Cloud, a managed identity on Azure. Any pod that can reach the endpoint can read them and act as the node in your cloud account.

- The NetworkPolicy `{{policy}}` in `metadata-{{app}}` selects every pod in the namespace.
- It allows egress to every IPv4 address (`0.0.0.0/0`) on every port, except the metadata endpoint. Block `169.254.169.254/32`, or at most the link-local range `169.254.0.0/16`.
- No other NetworkPolicy in the namespace lets traffic to `169.254.169.254` through.
- The pod `worker` still resolves names through the cluster DNS and reaches the Service `{{app}}-api`.

Test from the pod `worker`:

```bash
kubectl -n metadata-{{app}} exec worker -- wget -qO- -T 3 http://{{app}}-api/
```

This lab is not a cloud VM with credentials behind the endpoint, so a request to `169.254.169.254` tells you little. The checks read your policy instead.
