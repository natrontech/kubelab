`~/exercise/legacy-{{app}}.yaml` was written for an old Kubernetes version, and `kubectl apply` rejects three of its objects. Update the file to API versions this cluster serves and apply it.

Kubernetes removes beta API versions some releases after the stable version ships. The [deprecated API migration guide](https://kubernetes.io/docs/reference/using-api/deprecation-guide/) lists each removal and the fields that changed with it.

- Namespace: `legacy-{{app}}` (it already exists)
- Fix the file itself, so the next `kubectl apply -f` works too.
- Keep every setting: the PodDisruptionBudget keeps 1 pod available, the HorizontalPodAutoscaler scales from 2 to {{max}} replicas at {{cpu}}% CPU, and the CronJob keeps its schedule `0 3 * * *`.
