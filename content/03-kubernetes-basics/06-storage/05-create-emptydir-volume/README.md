Find out how long data in an [emptyDir](https://kubernetes.io/docs/concepts/storage/volumes/#emptydir) volume lives: across a container restart, and across a new pod.

1. Create a Deployment with an `emptyDir` volume:
   - Name: `{{app}}`
   - Namespace: `{{ns}}` (it already exists)
   - Image: `busybox:1.37` with the command `sh -c 'until [ -f /tmp/stop ]; do sleep 1; done'`. The container runs until the file `/tmp/stop` exists.
   - An `emptyDir` volume mounted at `/data`
2. Write a file into `/data` inside the pod.
3. Restart the container, not the pod: create `/tmp/stop` inside it. The container exits, and the kubelet starts it again in the same pod. Wait until `kubectl get pods` shows 1 restart.
4. Is the file still in `/data`? Write `yes` or `no` as the first line of `/root/survived.txt`.
5. Delete the pod and wait until the Deployment has created a new one.
6. Is the file in `/data` of the new pod? Write `yes` or `no` as the second line.
