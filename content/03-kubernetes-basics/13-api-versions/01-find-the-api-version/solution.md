```bash
kubectl api-resources | grep -E '{{kindA}}|{{kindB}}|{{kindC}}'
kubectl explain {{kindA}} | head -3
```

The APIVERSION column of `kubectl api-resources` holds the value for the manifest. `kubectl explain` shows the same as GROUP and VERSION. On Kubernetes 1.37 the kinds of this exercise are:

| Kind | apiVersion |
|---|---|
| CronJob | `batch/v1` |
| HorizontalPodAutoscaler | `autoscaling/v2` |
| PodDisruptionBudget | `policy/v1` |
| Ingress, IngressClass, NetworkPolicy | `networking.k8s.io/v1` |
| PriorityClass | `scheduling.k8s.io/v1` |
| Lease | `coordination.k8s.io/v1` |
| EndpointSlice | `discovery.k8s.io/v1` |

A group can serve several versions at once. `kubectl api-versions` lists them all, for example `autoscaling/v1` and `autoscaling/v2`. `kubectl api-resources` and `kubectl explain` show the preferred one, which is the version to write new manifests for. `kubectl explain <kind> --api-version=<group>/<version>` shows the fields of another served version.
