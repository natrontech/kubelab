```bash
kubectl create job update-servers -n updates --image=busybox:1.37 -- echo "Updating servers"
kubectl get job update-servers -n updates
kubectl logs job/update-servers -n updates
```

The Job controller creates a Pod with `restartPolicy: Never` and runs the command once. When the container exits with code 0, the Job counts one successful completion and gets the condition `Complete`. The Pod stays, so you can still read its logs.
