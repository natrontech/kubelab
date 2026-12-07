A process on the node `kubelab` burns CPU all the time, and its name looks harmless: a crypto miner hides in one of the pods. Find the pod it runs in, record it and delete its Deployment.

The miner runs in one of the pods in `{{team}}-staging` and `{{team}}-prod`. Every pod there runs a process with the same name, so the name alone does not tell you which pod it is.

- Write two lines to `/root/miner.txt`: the miner's pod as `<namespace>/<pod>`, then the process ID of the miner on the node.
- Delete the Deployment that runs the pod.
- Leave every other Deployment in both namespaces alone.

The processes of a container are ordinary processes on the node, so `top` and `ps` show them. The kernel puts each container into its own cgroup, and the container runtime knows which pod each container belongs to. [crictl](https://kubernetes.io/docs/tasks/debug/debug-cluster/crictl/) asks the container runtime of the node, here the containerd of k3s.
