```bash
kubectl get pdb -n {{ns}}
kubectl get pdb {{app}} -n {{ns}} -o yaml
```

`ALLOWED DISRUPTIONS` is 0. The budget says `minAvailable: 100%`, so with {{replicas}} pods it wants all {{replicas}} healthy (`desiredHealthy`). Any eviction would break that, so the API refuses every one and the drain retries forever.

Replace the rule with `maxUnavailable: 1`. A budget takes either `minAvailable` or `maxUnavailable`, never both, so the patch removes one and adds the other. `kubectl edit` works as well.

```bash
kubectl patch pdb {{app}} -n {{ns}} --type=json \
  -p '[{"op":"remove","path":"/spec/minAvailable"},{"op":"add","path":"/spec/maxUnavailable","value":1}]'
kubectl get pdb -n {{ns}}
```

`ALLOWED DISRUPTIONS` is now 1. A drain evicts one pod, waits until its replacement is ready on another node, and then evicts the next. Each eviction lowers the number until the replacement is ready again.

`minAvailable` set to the replica count minus one passes too, but only until someone scales the Deployment. At 10 replicas it would let several pods go at once. `maxUnavailable: 1` keeps meaning "one at a time" at any scale.

Two more traps from practice:

- A single replica with `minAvailable: 1` blocks a drain the same way. Run two replicas or accept the downtime.
- A selector that matches nothing protects nothing. `kubectl get pdb` then shows `ALLOWED DISRUPTIONS 0` and the status `expectedPods: 0`.

Do not drain the node in this lab: it is the only one, and a drain would evict the pods of every other exercise. `kubectl drain --dry-run=server` does not help either. It checks each eviction on its own and lists every pod, as if the budget allowed them all.
