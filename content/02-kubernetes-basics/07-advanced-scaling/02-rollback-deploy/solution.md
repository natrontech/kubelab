```bash
kubectl rollout history deployment {{app}} -n {{ns}}
kubectl rollout undo deployment {{app}} -n {{ns}}
kubectl rollout status deployment {{app}} -n {{ns}}
```

`kubectl rollout undo` copies the Pod template of the previous revision back into the Deployment. The Deployment then rolls out that template again as a new revision.

What went wrong: the update set the image to `nginx:1.92-alpine`, a tag that does not exist. `kubectl get pods -n {{ns}}` shows `ErrImagePull` or `ImagePullBackOff`. Because the strategy is `Recreate`, the Deployment had already stopped all old Pods, so nothing was left to serve traffic.
