The Deployment `{{app}}` in `node-repair-{{app}}` has {{replicas}} pods, and all of them stay `Pending`. Find out why the node `kubelab` refuses them and fix the node.

The scheduler places a pod only on a node that accepts it. An administrator can close a node for new pods in two ways. [Cordoning](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_cordon/) marks the whole node unschedulable, for example before maintenance. A [taint](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/) with the effect `NoSchedule` keeps out every pod without a matching toleration. Either one is easy to forget once the work is done.

Your lab has only this node. While it refuses pods, other exercises cannot start theirs. Fix it before you move on, use the solution, or stop the lab and choose **Start fresh**.

- The node `kubelab` accepts new pods again.
- All {{replicas}} pods of `{{app}}` are ready.
- Fix the node, not the Deployment: no tolerations, no node name, same number of replicas.
