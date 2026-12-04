`kubectl create` can create a Job directly, much like a Deployment. Everything after `--` on the command line becomes the command of the container.
---
See the examples in `kubectl create job --help`. The image goes into `--image`.
---
```bash
kubectl create job update-servers -n updates --image=busybox:1.37 -- echo "Updating servers"
kubectl get job update-servers -n updates
kubectl logs job/update-servers -n updates
```
