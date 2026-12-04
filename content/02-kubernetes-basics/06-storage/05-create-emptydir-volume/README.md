Find out how long data in an [emptyDir](https://kubernetes.io/docs/concepts/storage/volumes/#emptydir) volume lives.

1. Create a Deployment with an `emptyDir` volume:
   - Name: `debugger`
   - Namespace: `dev-team` (it already exists)
   - Image: `busybox:1.37`, kept running with a command such as `sleep 86400`
   - An `emptyDir` volume mounted at `/data`
2. Write a file into `/data` inside the pod.
3. Delete the pod and wait until the Deployment has created a new one.
4. Check whether the file still exists in the new pod. Write `yes` or `no` into `/root/survived.txt`.
