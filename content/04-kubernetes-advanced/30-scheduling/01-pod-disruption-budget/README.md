The Deployment `{{app}}` in `{{ns}}` runs {{replicas}} replicas. The nodes get drained for maintenance, but the drain hangs and keeps printing `Cannot evict pod as it would violate the pod's disruption budget`. The team wants drains to work, and never to lose more than one pod of `{{app}}` at a time.

`kubectl drain` evicts pods through the [Eviction API](https://kubernetes.io/docs/concepts/scheduling-eviction/api-eviction/). The API refuses an eviction that would break a [PodDisruptionBudget](https://kubernetes.io/docs/tasks/run-application/configure-pdb/), and the drain waits and retries. A budget only guards voluntary disruptions like this. A node that crashes ignores it.

- Fix the PodDisruptionBudget `{{app}}` in `{{ns}}` so a drain can evict one pod of `{{app}}` at a time, never two.
- The budget still covers all {{replicas}} pods of `{{app}}`.
- Leave the Deployment at {{replicas}} replicas.
