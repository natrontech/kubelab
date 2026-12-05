```bash
kubectl autoscale deployment {{app}} -n {{ns}} --min={{min}} --max={{max}} --cpu={{cpu}}%
kubectl get hpa {{app}} -n {{ns}}
```

`kubectl autoscale` creates an `autoscaling/v2` HorizontalPodAutoscaler named after the Deployment. The same object as a manifest:

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: {{app}}
  namespace: {{ns}}
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: {{app}}
  minReplicas: {{min}}
  maxReplicas: {{max}}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: {{cpu}}
```

`Utilization` is a percentage of the CPU request. The pods request `50m`, so a target of {{cpu}}% means the HPA adds replicas when the pods use more than {{cpu}}% of `50m` on average. Every 15 seconds the controller computes `ceil(currentReplicas * currentUtilization / {{cpu}})` and keeps the result between {{min}} and {{max}}.

`kubectl get hpa` shows the current and the target utilization in the `TARGETS` column. Right after you create the HPA it shows `<unknown>` until metrics-server has reported the pods.
