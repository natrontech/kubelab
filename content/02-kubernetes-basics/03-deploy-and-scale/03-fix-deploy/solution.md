```bash
kubectl rollout resume deployment {{app}} -n {{ns}}
kubectl rollout status deployment {{app}} -n {{ns}}
```

The Deployment had `spec.paused: true`. While a Deployment is paused, the controller does not roll out the pod template, so no ReplicaSet and no pods exist. `kubectl rollout resume` sets `paused` back to false and the rollout starts.
