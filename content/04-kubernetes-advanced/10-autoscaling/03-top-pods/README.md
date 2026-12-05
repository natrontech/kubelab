Six batch pods run in the namespace `{{ns}}`. Find the one that uses the most CPU and the one that uses the most memory.

metrics-server asks the kubelet on every node for the CPU and memory usage of each container, about every 15 seconds. `kubectl top` shows these numbers, and the HorizontalPodAutoscaler uses the same source. Read more in [Resource metrics pipeline](https://kubernetes.io/docs/tasks/debug/debug-cluster/resource-metrics-pipeline/).

- Write the name of the pod with the highest CPU usage to `~/exercise/top-cpu.txt`.
- Write the name of the pod with the highest memory usage to `~/exercise/top-memory.txt`.
- Each file holds only the pod name.
