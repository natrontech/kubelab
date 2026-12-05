```bash
kubectl get pods -n node-repair-{{app}}
kubectl describe pod -n node-repair-{{app}} | grep -A3 Events
kubectl describe node kubelab | grep -E 'Unschedulable|Taints'
```

The event `FailedScheduling` names the reason. On this cluster it is one of two:

- `node(s) were unschedulable`: the node is cordoned. `kubectl get nodes` shows it as `Ready,SchedulingDisabled`.
- `node(s) had untolerated taint(s)`: the node carries a `NoSchedule` taint. `kubectl describe node` shows its key.

Fix the one you found:

```bash
kubectl uncordon kubelab
kubectl taint nodes kubelab <key>:NoSchedule-
```

`kubectl cordon` sets `spec.unschedulable` on the node, and the node controller adds the taint `node.kubernetes.io/unschedulable:NoSchedule` to match. `kubectl uncordon` clears both. A taint set with `kubectl taint` stays until you remove it: the same command with a trailing dash after the effect. As soon as the node accepts pods, the scheduler retries the Pending pods and they start.

A toleration in the Deployment would also get the pods past a taint, and a `nodeName` skips the scheduler entirely. Both hide the problem: every other workload still finds the node closed. On a single-node cluster like this one, nothing new runs until the node is open again.
