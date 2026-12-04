```bash
kubectl create deployment continents --image=redis:8.2-alpine --replicas=7 -n earth
kubectl get deployment continents -n earth
```

`--replicas=7` sets `spec.replicas` of the Deployment. The Deployment creates a ReplicaSet, and the ReplicaSet starts pods until seven of them run. If a pod dies, the ReplicaSet replaces it.
