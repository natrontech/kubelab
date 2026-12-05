```bash
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
spec:
  containers:
    - name: {{pod}}
      image: nginx:1.29-alpine
      resources:
        limits:
          memory: {{memory}}
          cpu: {{cpu}}
EOF
```

`Mi` means mebibytes, and `m` means a thousandth of a CPU core, so `500m` is half a core. The kubelet throttles the container when it wants more CPU, and the kernel kills it when it uses more memory than the limit. Without requests, Kubernetes sets the requests equal to the limits.
