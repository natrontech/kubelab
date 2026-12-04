```bash
kubectl rollout resume deployment cold -n winter
kubectl rollout status deployment cold -n winter
```

The Deployment had `spec.paused: true`. While a Deployment is paused, the controller does not roll out the pod template, so no ReplicaSet and no pods exist. `kubectl rollout resume` sets `paused` back to false and the rollout starts.
