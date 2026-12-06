A vendor installed a remote access daemon on the node `kubelab` long ago, and it still listens on TCP port {{port}}. Nobody uses it. Remove it from the node for good.

Every program that accepts connections is one more way into a node. A Kubernetes node should run little besides the kubelet, the container runtime and what they need. To remove a service, find the program behind the port with [`ss`](https://man7.org/linux/man-pages/man8/ss.8.html), find out what starts it, and take away both.

- Nothing listens on port {{port}}, and nothing starts the service again after a reboot.
- The program's file is deleted from the node.
- Leave everything else running. k3s and its pods need their ports.
