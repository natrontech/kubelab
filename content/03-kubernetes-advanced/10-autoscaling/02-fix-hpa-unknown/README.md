The HorizontalPodAutoscaler `{{app}}` in the namespace `{{ns}}` never scales: `kubectl get hpa` shows `<unknown>` as its CPU target. Find out why and fix it.

An HPA with a `Utilization` target works in percent of the CPU request. It adds up the usage of all pods, divides it by the sum of their requests and compares the result with the target. When a container has no CPU request, there is nothing to divide by, and the HPA does not act. Read more in [Horizontal Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/).

- Namespace: `{{ns}}`
- Keep the HPA `{{app}}` and its target of {{cpu}}% CPU utilization.
- When you are done, the HPA shows a percentage instead of `<unknown>`.
