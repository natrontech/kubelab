Save this manifest as `{{app}}.yaml` and apply it with `kubectl apply -f {{app}}.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{app}}
  namespace: {{ns}}
spec:
  replicas: 1
  selector:
    matchLabels:
      app: {{app}}
  template:
    metadata:
      labels:
        app: {{app}}
    spec:
      containers:
      - name: busybox
        image: busybox:1.37
        command: ["sleep", "86400"]
        volumeMounts:
        - name: data
          mountPath: /data
      volumes:
      - name: data
        emptyDir: {}
```

```bash
kubectl exec deploy/{{app}} -n {{ns}} -- sh -c 'echo "Hello World" > /data/hello.txt'
kubectl delete pod -n {{ns}} -l app={{app}}
kubectl exec deploy/{{app}} -n {{ns}} -- ls /data    # empty
echo no > /root/survived.txt
```

The kubelet creates an `emptyDir` volume when a pod starts on a node and deletes it when the pod is removed. The new pod gets a new, empty volume, so the file is gone. The volume does survive a restart of a container inside the same pod, which makes it useful for caches and for sharing files between containers.
