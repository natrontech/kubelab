```bash
kubectl top pod -n {{ns}} --sort-by=cpu
kubectl top pod -n {{ns}} --sort-by=memory
echo {{cpuPod}} > ~/exercise/top-cpu.txt
echo {{memPod}} > ~/exercise/top-memory.txt
```

`{{cpuPod}}` runs an endless shell loop. Its CPU limit of `200m` caps it at a fifth of a core, so `kubectl top` shows about `200m`. The other pods sleep and use `0m` or `1m`.

`{{memPod}}` writes 64 MiB to an `emptyDir` volume with `medium: Memory`. That volume lives in RAM, and its files count against the memory of the container, so `kubectl top` shows about `64Mi`.

`kubectl top` shows the working set: the memory the kernel cannot easily free. A container that goes over its memory limit gets killed, so this is the number to watch. `kubectl top pod --containers` splits the usage per container, and `kubectl top node` shows the whole node.
