```bash
kubectl get deployments -n {{ns}}
kubectl scale deployment {{app}} -n {{ns}} --replicas={{replicas}}
```

`kubectl scale` only changes `spec.replicas`. The pod template stays the same, so there is no new rollout: the existing ReplicaSet starts more pods.
