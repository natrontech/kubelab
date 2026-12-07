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
        command: ["sh", "-c", "until [ -f /tmp/stop ]; do sleep 1; done"]
        volumeMounts:
        - name: data
          mountPath: /data
      volumes:
      - name: data
        emptyDir: {}
```

```bash
kubectl exec deploy/{{app}} -n {{ns}} -- sh -c 'echo "Hello World" > /data/hello.txt'
kubectl exec deploy/{{app}} -n {{ns}} -- touch /tmp/stop
kubectl get pods -n {{ns}}                           # RESTARTS 1
kubectl exec deploy/{{app}} -n {{ns}} -- ls /data    # hello.txt
kubectl delete pod -n {{ns}} -l app={{app}}
kubectl exec deploy/{{app}} -n {{ns}} -- ls /data    # empty
printf 'yes\nno\n' > /root/survived.txt
```

The kubelet creates an `emptyDir` volume when a pod starts on a node and deletes it when the pod is removed. A container restart keeps the pod, so the volume and the file stay. The container's own file system is new after the restart: `/tmp/stop` is gone, so the loop runs again. A deleted pod takes its volume with it, and the new pod gets a new, empty one.

That makes `emptyDir` right for caches, scratch space and files that containers of one pod share, such as an init container that prepares a config. Data that must outlive the pod needs a PersistentVolumeClaim.
