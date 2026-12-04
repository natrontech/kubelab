```bash
kubectl get deployments -n castle
kubectl scale deployment knights -n castle --replicas=3
```

`kubectl scale` only changes `spec.replicas`. The pod template stays the same, so there is no new rollout: the existing ReplicaSet starts two more pods.
