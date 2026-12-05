Create a HorizontalPodAutoscaler that scales the Deployment `{{app}}` in the namespace `{{ns}}` on its CPU usage.

An HPA compares the CPU usage of the pods with their CPU requests. When the average is above the target, it adds replicas. When it is below, it removes them, always within the range you set. The Deployment already requests CPU, so the HPA can compute the utilization. Read more in [Horizontal Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/).

- HPA: name `{{app}}`, API version `autoscaling/v2`
- Target: the Deployment `{{app}}`
- Replicas: at least {{min}}, at most {{max}}
- Metric: an average CPU utilization of {{cpu}}%
- Do not change the Deployment.
