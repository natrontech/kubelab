```yaml
apiVersion: v1
kind: Pod
metadata:
  name: simple-pod
  namespace: pink
spec:
  containers:
  - name: simple-pod
    image: nginx:1.29-alpine
    volumeMounts:
    - name: web-server-data-volume
      mountPath: /data
  volumes:
  - name: web-server-data-volume
    configMap:
      name: web-server-data
```

```bash
kubectl apply -f pod.yaml
kubectl exec simple-pod -n pink -- cat /data/background
```

The `configMap` volume turns every key of the ConfigMap into a file with the value as its content. The `volumeMounts` entry places that volume at `/data` in the container. When you change the ConfigMap, the kubelet updates the files after a short delay.
