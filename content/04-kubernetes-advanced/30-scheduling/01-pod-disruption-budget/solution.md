```bash
kubectl create pdb {{app}} -n {{ns}} --selector=app={{app}} --min-available=2
kubectl get pdb -n {{ns}}
```

The budget counts the healthy pods its selector matches. With {{replicas}} ready pods and `minAvailable: 2`, it allows {{replicas}} minus 2 evictions at a time. Each eviction lowers that number until a replacement pod is ready again.

The same as YAML:

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: {{app}}
  namespace: {{ns}}
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: {{app}}
```

`maxUnavailable: 1` is the other style. It scales with the Deployment: at 10 replicas it still lets one pod go at a time, while `minAvailable: 2` would let eight go.

Two traps from practice:

- A budget that allows 0 disruptions blocks a drain forever. `minAvailable` equal to the replica count does that, and so does a single replica with `minAvailable: 1`. `kubectl drain` then prints `Cannot evict pod as it would violate the pod's disruption budget` and retries.
- A selector that matches nothing protects nothing. `kubectl get pdb` shows `ALLOWED DISRUPTIONS 0` and the status `expectedPods: 0`.

Do not drain the node in this lab: it is the only one, and a drain would evict the pods of every other exercise. `kubectl drain --dry-run=server` does not help either. It checks each eviction on its own and lists every pod, as if the budget allowed them all.
