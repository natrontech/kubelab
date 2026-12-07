The Deployment `{{app}}` in `{{ns}}` must keep running when the cluster is full. Give its pods a higher priority than ordinary workloads.

A [PriorityClass](https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/) maps a name to a number. Pods with a higher number leave the scheduling queue first. When a node is full, the scheduler may preempt, that is evict, pods with a lower priority to make room. Pods without a class get 0, or the value of the class marked `globalDefault`.

- Create the PriorityClass `{{class}}` with the value {{value}} and a description.
- It is not the global default.
- Both pods of `{{app}}` run with this priority.
