The Deployment `{{app}}` in `{{ns}}` runs {{replicas}} replicas. Next week the nodes get drained for maintenance one by one, and the shop must keep serving. Make sure a drain never takes `{{app}}` below 2 running pods.

`kubectl drain` evicts pods through the [Eviction API](https://kubernetes.io/docs/concepts/scheduling-eviction/api-eviction/). The API refuses an eviction that would break a [PodDisruptionBudget](https://kubernetes.io/docs/tasks/run-application/configure-pdb/), and the drain waits and retries. A budget only guards voluntary disruptions like this. A node that crashes ignores it.

- Create a PodDisruptionBudget named `{{app}}` in `{{ns}}`.
- It selects the pods of `{{app}}` and keeps at least 2 of them available.
- Leave the Deployment at {{replicas}} replicas.
