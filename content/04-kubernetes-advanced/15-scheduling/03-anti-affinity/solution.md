```bash
kubectl get pods -n {{ns}}
kubectl describe pod -n {{ns}} -l app={{app}} | grep -A4 Events
kubectl edit deployment {{app}} -n {{ns}}
```

The event reads `0/1 nodes are available: 1 node(s) didn't match pod anti-affinity rules`. The pod template requires that no two pods of `{{app}}` share a value of `kubernetes.io/hostname`, so at most one pod per node. With one node, one pod runs and the rest wait for nodes that never come.

Replace the required rule with a preferred one:

```yaml
      affinity:
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
          - weight: 100
            podAffinityTerm:
              labelSelector:
                matchLabels:
                  app: {{app}}
              topologyKey: kubernetes.io/hostname
```

The rollout still hangs. Anti-affinity works in both directions: the scheduler also checks the rules of pods that already run. The one old pod still carries the required rule, so no new pod of `{{app}}` may join it on the node. The Deployment keeps that old pod until a new one is ready, and the new ones wait for the old one to go. Break the deadlock by deleting the pods:

```bash
kubectl delete pods -n {{ns}} -l app={{app}}
kubectl rollout status deployment {{app}} -n {{ns}}
```

The scheduler now scores nodes without pods of `{{app}}` higher, by up to the weight, but places a pod anyway when no such node exists. On a cluster with three nodes the pods still spread out.

`IgnoredDuringExecution` in both names means the rule counts only when the pod is placed. Pods already running stay where they are when labels change later.

Use `required` when sharing a node is worse than not running, such as two replicas of a quorum on one node. Then make sure there are enough nodes, or scale down. For an even spread across many nodes or zones, `topologySpreadConstraints` is the more precise tool. One with `topologyKey: kubernetes.io/hostname` and `whenUnsatisfiable: ScheduleAnyway` solves this exercise too.
