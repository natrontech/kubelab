```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
spec:
  containers:
  - name: {{pod}}
    image: nginx:1.29-alpine
    volumeMounts:
    - name: {{cm}}-volume
      mountPath: /{{dir}}
  volumes:
  - name: {{cm}}-volume
    configMap:
      name: {{cm}}
```

```bash
kubectl apply -f pod.yaml
kubectl exec {{pod}} -n {{ns}} -- cat /{{dir}}/background
```

The `configMap` volume turns every key of the ConfigMap into a file with the value as its content. The `volumeMounts` entry places that volume at `/{{dir}}` in the container. When you change the ConfigMap, the kubelet updates the files after a short delay.
