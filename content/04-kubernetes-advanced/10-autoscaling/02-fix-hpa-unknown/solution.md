```bash
kubectl get hpa -n {{ns}}
kubectl describe hpa {{app}} -n {{ns}}
kubectl set resources deployment {{app}} -n {{ns}} --containers=api --requests=cpu=100m
kubectl rollout status deployment {{app}} -n {{ns}}
kubectl get hpa {{app}} -n {{ns}} --watch
```

`kubectl describe hpa` shows the condition `ScalingActive` as `False` with the reason `FailedGetResourceMetric` and a message like `missing request for cpu in container api`. The container requests memory, but no CPU, so the HPA has nothing to compute a percentage of.

`kubectl set resources` adds the CPU request to the pod template and keeps the memory request. The Deployment rolls out new pods. Once metrics-server has measured them, after about 30 seconds, the HPA shows the utilization, for example `cpu: 0%/{{cpu}}%`, and `ScalingActive` turns `True`.

A CPU limit without a request also works: Kubernetes then sets the request to the limit. An `AverageValue` target such as `100m` needs no request at all. The task keeps the percentage, so the Deployment is the place to fix.
