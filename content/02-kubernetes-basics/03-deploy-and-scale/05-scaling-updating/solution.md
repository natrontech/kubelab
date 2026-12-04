```bash
kubectl scale deployment hot -n summer --replicas=3
kubectl set image deployment/hot -n summer summer=nginx:1.29-alpine
kubectl rollout status deployment/hot -n summer

# Only if the new version fails:
kubectl rollout undo deployment/hot -n summer
```

A new image changes the pod template, so the Deployment creates a new ReplicaSet. It moves pods from the old ReplicaSet to the new one step by step, and the application keeps serving during the update. The old ReplicaSet stays at zero replicas, and `kubectl rollout undo` scales it back up.
