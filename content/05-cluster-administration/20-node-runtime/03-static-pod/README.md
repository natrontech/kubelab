Run the pod `{{app}}` as a static pod on the node `kubelab`, in the namespace `{{ns}}`.

A [static pod](https://kubernetes.io/docs/tasks/configure-pod-container/static-pod/) comes from a file, not from the API. The kubelet watches one directory and runs every pod manifest in it. It then creates a read-only mirror pod in the API, so kubectl shows it. On a kubeadm cluster the API server, etcd, the scheduler and the controller manager are static pods: that is how the control plane starts before there is an API server to ask.

- Put the manifest `{{app}}.yaml` into the directory the kubelet watches for static pods.
- The pod is called `{{app}}` and runs in `{{ns}}`.
- It runs `nginx:1.29-alpine` with the container port `{{port}}`.
