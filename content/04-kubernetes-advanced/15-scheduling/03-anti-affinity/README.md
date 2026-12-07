The Deployment `{{app}}` in `{{ns}}` asks for {{replicas}} replicas, but only one pod runs. The others stay `Pending`. Find the reason and fix the Deployment so all replicas run.

[Pod anti-affinity](https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/#inter-pod-affinity-and-anti-affinity) keeps pods apart: a pod avoids nodes that already run pods matching a label selector. The topology key says what "apart" means, for example another node or another zone. The rule comes in two strengths, and the wrong one can block a rollout.

- All {{replicas}} pods of `{{app}}` run.
- The pods still prefer to run on different nodes, so a cluster with more nodes spreads them.
- Keep {{replicas}} replicas.
