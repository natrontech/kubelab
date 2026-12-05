```bash
kubectl create deployment {{app}} --image=redis:8.2-alpine --replicas={{replicas}} -n {{ns}}
kubectl get deployment {{app}} -n {{ns}}
```

`--replicas={{replicas}}` sets `spec.replicas` of the Deployment. The Deployment creates a ReplicaSet, and the ReplicaSet starts pods until {{replicas}} of them run. If a pod dies, the ReplicaSet replaces it.
