Save this manifest as `debugger.yaml` and apply it with `kubectl apply -f debugger.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: debugger
  namespace: dev-team
spec:
  replicas: 1
  selector:
    matchLabels:
      app: debugger
  template:
    metadata:
      labels:
        app: debugger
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
kubectl exec deploy/debugger -n dev-team -- sh -c 'echo "Hello World" > /data/hello.txt'
kubectl delete pod -n dev-team -l app=debugger
kubectl exec deploy/debugger -n dev-team -- ls /data    # empty
echo no > /root/survived.txt
```

The kubelet creates an `emptyDir` volume when a pod starts on a node and deletes it when the pod is removed. The new pod gets a new, empty volume, so the file is gone. The volume does survive a restart of a container inside the same pod, which makes it useful for caches and for sharing files between containers.
