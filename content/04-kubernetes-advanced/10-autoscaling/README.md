Kubernetes can change the number of replicas for you. A HorizontalPodAutoscaler (HPA) compares the CPU usage of the pods with their CPU requests and scales a Deployment between a minimum and a maximum. The usage comes from metrics-server, the same source that `kubectl top` reads.

## You will learn how to
- Create a HorizontalPodAutoscaler for a Deployment
- Find out why an HPA shows `<unknown>` and fix it
- Find the pods that use the most CPU and memory with `kubectl top`
