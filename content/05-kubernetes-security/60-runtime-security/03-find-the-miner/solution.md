Sort the processes by CPU and note the process ID of `kube-healthd`, the busy one:

```bash
ps -eo pid,pcpu,comm --sort=-pcpu | head
```

Its cgroup ends with the ID of its container. Ask the container runtime for the pod:

```bash
cat /proc/<pid>/cgroup
crictl ps | grep <first 13 characters of the container ID>
crictl inspect <container ID> | jq '.status.labels'
```

`crictl ps` shows the pod and its namespace next to each container. `crictl inspect` has the same in the labels `io.kubernetes.pod.name` and `io.kubernetes.pod.namespace`. Record the pod, then delete its Deployment:

```bash
echo {{team}}-{{env}}/<pod> > /root/miner.txt
kubectl -n {{team}}-{{env}} delete deployment {{app}}
```

The path in `/proc/<pid>/cgroup` depends on the cgroup driver. With the systemd driver it looks like `kubepods.slice/kubepods-burstable.slice/kubepods-burstable-pod<uid>.slice/cri-containerd-<id>.scope`, with the cgroupfs driver like `/kubepods/burstable/pod<uid>/<id>`. Both carry the pod's UID too: `kubectl get pods -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,UID:.metadata.uid` finds it (systemd writes the UID with underscores instead of dashes).

The other way round works as well: `crictl inspect --output go-template --template '{{.info.pid}}' <container ID>` prints the process ID of a container.

`kube-healthd` is a shell script from the ConfigMap `agent`. The kernel names a script's process after the script's file, so `top` shows `kube-healthd` and `ps -ef` shows `/bin/sh /opt/agent/kube-healthd`. Real miners pick names like this on purpose. In `{{app}}-env`, `BATCH` is two billion, so the loop never sleeps. The CPU limit of 200m keeps it at a fifth of a CPU; without a limit, it would take every free cycle of the node.

Deleting only the pod does not help: the ReplicaSet starts a new one at once. Delete the Deployment, which also deletes its ReplicaSet and pods.
