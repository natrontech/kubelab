```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: {{policy}}
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: [""]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["pods"]
    - apiGroups: ["apps"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["deployments"]
  variables:
  - name: spec
    expression: "object.kind == 'Pod' ? object.spec : object.spec.template.spec"
  - name: images
    expression: "variables.spec.containers.map(c, c.image) + (has(variables.spec.initContainers) ? variables.spec.initContainers.map(c, c.image) : [])"
  validations:
  - expression: "variables.images.all(i, i.startsWith('{{registry}}/'))"
    message: "Images must come from {{registry}}/."
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: {{policy}}-binding
spec:
  policyName: {{policy}}
  validationActions: [Deny]
  matchResources:
    namespaceSelector:
      matchLabels:
        registry-policy: restricted
```

```bash
kubectl apply -f policy.yaml
kubectl -n {{team}}-prod run test --image=nginx:1.29-alpine --dry-run=server
kubectl -n {{team}}-prod run test --image={{registry}}/kubelab/app:1.0 --dry-run=server
kubectl -n {{team}}-dev run test --image=nginx:1.29-alpine --dry-run=server
```

The policy holds the rule. `matchConstraints` limits it to creating and updating Pods and Deployments. The variable `spec` picks the pod spec: a Pod has it in `spec`, a Deployment in `spec.template.spec`. `images` collects the images of the containers and, if there are any, of the init containers. Without `has()`, the expression fails on a Pod without init containers.

The trailing slash in `'{{registry}}/'` matters. Without it, `{{registry}}.attacker.example/nginx` passes too. An image without a registry, like `nginx:1.29-alpine`, means `docker.io/library/nginx:1.29-alpine`, so it fails the check.

The binding decides where and how the policy acts. `namespaceSelector` picks the namespaces by label, so a new namespace with `registry-policy=restricted` is covered at once. `validationActions: [Deny]` refuses the request. `Warn` would only print a warning, and `Audit` would only write the result to the audit log. Both are good for trying a policy before you enforce it.

A policy checks requests, not running objects: pods that ran before the binding keep running. The Deployment rule makes the error show up on `kubectl apply`. Without it, the Deployment is accepted and only its ReplicaSet fails to create pods. StatefulSets, DaemonSets and Jobs follow the same pattern with `spec.template.spec`, CronJobs with `spec.jobTemplate.spec.template.spec`.

The older way to do this is the ImagePolicyWebhook admission plugin. It sends each Pod to an external webhook and needs API server flags and a kubeconfig for the webhook.
