```bash
kubectl describe pod {{pod}} -n {{ns}}
kubectl patch pod {{pod}} -n {{ns}} --subresource resize \
  -p '{"spec":{"containers":[{"name":"web","resources":{"requests":{"memory":"64Mi"}}}]}}'
```

The container requested `100Gi` of memory. The scheduler only places a pod on a node with enough free memory for all requests, so the pod stayed `Pending` with `Insufficient memory`. The `resize` subresource changes the resources of an existing pod, and the scheduler then places it.

The classic way works as well: `kubectl get pod {{pod}} -n {{ns}} -o yaml > {{pod}}.yaml`, change the request in the file, and run `kubectl replace --force -f {{pod}}.yaml`.
