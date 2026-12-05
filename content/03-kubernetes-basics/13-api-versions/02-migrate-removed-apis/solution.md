`kubectl apply -f ~/exercise/legacy-{{app}}.yaml` creates the Deployment and fails for the rest with errors like `no matches for kind "PodDisruptionBudget" in version "policy/v1beta1"`. `kubectl api-resources` shows the versions the cluster serves:

| Kind | Old apiVersion | Current apiVersion | Removed in |
|---|---|---|---|
| PodDisruptionBudget | `policy/v1beta1` | `policy/v1` | 1.25 |
| CronJob | `batch/v1beta1` | `batch/v1` | 1.25 |
| HorizontalPodAutoscaler | `autoscaling/v2beta1` | `autoscaling/v2` | 1.25 |

The PodDisruptionBudget and the CronJob keep their fields. The HorizontalPodAutoscaler moved the CPU target into a `target` object, so the metric changes too:

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: {{app}}
  namespace: legacy-{{app}}
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: {{app}}
  minReplicas: 2
  maxReplicas: {{max}}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: {{cpu}}
```

After the edit, `kubectl apply -f ~/exercise/legacy-{{app}}.yaml` creates all objects. Only changing the apiVersion of the HorizontalPodAutoscaler is not enough: `kubectl apply` validates fields strictly and rejects `targetAverageUtilization`.

`kubectl explain <kind>` shows the fields of the preferred version, so you can check a manifest against the cluster before you apply it. `kubectl apply --dry-run=server -f <file>` sends it to the API server for validation without creating anything.
