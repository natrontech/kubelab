```bash
kubectl run simple-pod --image=nginx:1.29-alpine -n app1
kubectl get pods -n app1
```

`kubectl run` builds a Pod object with one container and sends it to the API server. The scheduler picks a node, and the kubelet on that node pulls the image and starts the container. The pod shows `ContainerCreating` while the image is pulled and `Running` once the container is up.
