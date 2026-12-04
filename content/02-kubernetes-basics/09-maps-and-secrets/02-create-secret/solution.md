```bash
kubectl create secret generic db-config -n orange --from-literal=USERNAME=admin --from-literal=PASSWORD=supersafe
kubectl get secret db-config -n orange -o jsonpath='{.data.USERNAME}' | base64 -d
```

kubectl stores each value base64-encoded in the `data` field. Base64 is an encoding, not encryption: anyone who can read the Secret can decode it. Protect Secrets with RBAC and, on real clusters, encryption at rest.
