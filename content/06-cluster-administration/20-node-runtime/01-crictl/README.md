The pod `{{app}}` in `{{ns}}` runs one container. Find that container in the container runtime, note its ID and stop it there, below Kubernetes.

kubectl only talks to the API server. When the API server or the kubelet has a problem, you look at the runtime directly. [crictl](https://kubernetes.io/docs/tasks/debug/debug-cluster/crictl/) speaks the container runtime interface (CRI), the same API the kubelet uses to start containers. On this node it talks to the containerd inside k3s.

- Write the ID of the container `{{app}}` to `~/exercise/container-id.txt`.
- Stop that container with crictl.
- The kubelet starts a new container for the pod. Leave the pod itself alone.
