```bash
crictl pods --name {{app}} --namespace {{ns}}
crictl pods --name {{app}} --namespace {{ns}} -q > ~/exercise/sandbox-id.txt
crictl ps --name {{app}} --namespace {{ns}}
crictl ps --name {{app}} --namespace {{ns}} -q > ~/exercise/container-id.txt
crictl stop $(cat ~/exercise/container-id.txt)
kubectl get pod -n {{ns}} {{app}}
```

`crictl pods` lists pod sandboxes. A sandbox holds the pod's network namespace, kept open by a small `pause` container, and the pod's containers join it. Kubernetes never shows its ID, so the runtime is the only place to find it.

`crictl ps` lists running containers with their ID, image, name and pod. `-q` prints only the full IDs. `--name` and `--namespace` filter by the container name and the namespace of its pod.

`crictl stop` asks containerd to end the container. Kubernetes did not ask for this, so the kubelet sees a container that exited and applies the pod's `restartPolicy`, here `Always`. It starts a new container with a new ID. `kubectl get pod` shows the restart count go up, and `kubectl describe pod` shows the old container under `Last State`.

Other crictl commands you need on a node:

```bash
crictl inspect <container-id>     # the full container config, with PID and mounts
crictl logs <container-id>        # logs, also when the API server is down
crictl images                     # images in containerd
```

On a kubeadm node crictl reads its endpoint from `/etc/crictl.yaml`, usually `unix:///run/containerd/containerd.sock`. k3s ships its own crictl that knows the socket `/run/k3s/containerd/containerd.sock`.
