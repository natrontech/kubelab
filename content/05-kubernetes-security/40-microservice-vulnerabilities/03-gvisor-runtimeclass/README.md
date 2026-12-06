The Deployment `{{app}}` in `sandbox-{{app}}` handles files that users upload, and its pods share the node's kernel with everything else. Run them in the gVisor sandbox instead.

[gVisor](https://gvisor.dev/docs/) puts its own kernel, written in Go, between the container and the host. The container's system calls go to that kernel, so a bug the app exploits hits gVisor, not the node. containerd on this node already has a handler for it, called `runsc`. What is missing is a [RuntimeClass](https://kubernetes.io/docs/concepts/containers/runtime-class/) that lets pods ask for it.

- A RuntimeClass `{{rc}}` points to the handler `runsc`.
- The pods of `{{app}}` use the RuntimeClass `{{rc}}`.
- All {{replicas}} pods of `{{app}}` are ready.
- Inside each pod, `dmesg` shows that gVisor runs it.
