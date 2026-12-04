```bash
kubectl describe pod myapplication -n prod
kubectl set image pod/myapplication -n prod web=nginx:1.29-alpine
```

The container `web` used the image `nignx`, which does not exist, so the pod stayed in `ImagePullBackOff`. Most fields of a pod are immutable, but the container image may change. The kubelet then pulls the new image and restarts only that container.
