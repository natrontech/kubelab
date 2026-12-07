Only images from `{{registry}}` may run in the production and staging namespaces of the team {{team}}. Write a ValidatingAdmissionPolicy that refuses every other image there, and bind it so that it acts on those namespaces only.

A [ValidatingAdmissionPolicy](https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/) checks each request with CEL expressions inside the API server, without a webhook. A ValidatingAdmissionPolicyBinding decides where the policy applies and what happens to a request that fails it.

- A ValidatingAdmissionPolicy `{{policy}}` and a ValidatingAdmissionPolicyBinding `{{policy}}-binding` exist. The binding denies requests that fail the policy.
- The policy acts on every namespace with the label `registry-policy=restricted`. Today these are `{{team}}-prod` and `{{team}}-staging`.
- There, the API server refuses Pods and Deployments unless the image of every container starts with `{{registry}}/`. Init containers count too.
- Pods and Deployments with images from `{{registry}}/` are still accepted there.
- Other namespaces, like `{{team}}-dev`, accept images from any registry.

Test your policy with `kubectl run --dry-run=server`: the API server sends the request through admission without creating the Pod. Other tasks may share this cluster, so a policy that acts on every namespace would break them.
