Find out why a pod cannot reach a Service in its own namespace, and repair it. The pod `client` in `{{ns}}` should load the nginx page from the Service `{{app}}`. It gets nothing. More than one thing is wrong. Read more in [Debug Services](https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/).

The NetworkPolicy `{{policy}}` limits where the pods in `{{ns}}` may connect to. Your security team wants that limit to stay.

## Requirements

- `client` resolves `{{app}}.{{ns}}.svc.cluster.local` and loads the nginx page through the Service `{{app}}`.
- Keep `{{policy}}`. It still selects every pod in `{{ns}}`, and the pods reach nothing outside `{{ns}}` except the cluster DNS.

Test from the pod with:

```bash
kubectl exec -n {{ns}} client -- wget -qO- -T 3 http://{{app}}
```
