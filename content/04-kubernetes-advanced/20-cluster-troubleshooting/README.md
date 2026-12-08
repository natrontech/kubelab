When a whole cluster misbehaves, the cause is often outside your namespace: a NetworkPolicy, the cluster DNS, the entry point for traffic, or the node itself. These exercises break the cluster on purpose, and you find and fix the cause.

Some exercises change `kube-system` or the node `kubelab`. Solve each one before you start the next, or the next one may fail for the same reason.

## You will learn how to
- Test connectivity between pods in different namespaces
- Route traffic into the cluster with the Gateway API
- Repair a crashing cluster add-on from its logs
- Find out why a node refuses new pods
- Tell a DNS failure from a connection failure and repair both
