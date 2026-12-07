```bash
kubectl create priorityclass {{class}} --value={{value}} --description="Pods that must keep running"
kubectl patch deployment {{app}} -n {{ns}} \
  -p '{"spec":{"template":{"spec":{"priorityClassName":"{{class}}"}}}}'
kubectl get pods -n {{ns}} -o custom-columns=NAME:.metadata.name,PRIORITY:.spec.priority
```

The PriorityClass is cluster-wide, so every namespace can use it. The patch changes the pod template, and the Deployment rolls out new pods. The admission plugin `Priority` looks up the class for each new pod and writes its value to `spec.priority`. Pods that existed before keep their old priority, which is why the rollout matters.

The cluster already has two classes: `system-cluster-critical` and `system-node-critical`, with values around two billion. They are for components like CoreDNS and kube-proxy. Values above one billion are reserved for them.

Priority has a cost. A class with `preemptionPolicy: Never` puts its pods ahead in the queue but never evicts others. Without it, a busy high-priority Deployment can push out everything below it. Grant high values sparingly, and limit who may use them with a ResourceQuota scoped to the class.
