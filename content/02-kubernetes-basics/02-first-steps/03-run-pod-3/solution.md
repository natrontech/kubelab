```bash
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: hungry-server
  namespace: app3
spec:
  containers:
    - name: hungry-server
      image: nginx:1.29-alpine
      resources:
        limits:
          memory: 500Mi
          cpu: 500m
EOF
```

`500Mi` is 500 mebibytes and `500m` is half a CPU core. The kubelet throttles the container when it wants more CPU, and the kernel kills it when it uses more memory than the limit. Without requests, Kubernetes sets the requests equal to the limits.
