Below the API sits the node. The kubelet starts containers through the container runtime interface (CRI), gives them an address through a CNI plugin and runs static pods from files on disk, also when the API server is down. These exercises work on the node itself, as root.

KubeLab runs k3s, which packs the kubelet, containerd and flannel into one binary. The paths differ from a kubeadm cluster, and each exercise names both.

## You will learn how to
- Find and stop a container with crictl
- Read the CNI configuration and the pod network of a node
- Run a static pod from a manifest file
- Connect a StorageClass to a CSI driver and follow a claim to its volume
