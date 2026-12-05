```bash
kubectl scale deployment {{app}} -n {{ns}} --replicas={{replicas}}
kubectl set image deployment/{{app}} -n {{ns}} summer=nginx:1.29-alpine
kubectl rollout status deployment/{{app}} -n {{ns}}

# Only if the new version fails:
kubectl rollout undo deployment/{{app}} -n {{ns}}
```

A new image changes the pod template, so the Deployment creates a new ReplicaSet. It moves pods from the old ReplicaSet to the new one step by step, and the application keeps serving during the update. The old ReplicaSet stays at zero replicas, and `kubectl rollout undo` scales it back up.
