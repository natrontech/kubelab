```bash
kubectl create job {{job}} -n {{ns}} --image=busybox:1.37 -- echo "Updating servers"
kubectl get job {{job}} -n {{ns}}
kubectl logs job/{{job}} -n {{ns}}
```

The Job controller creates a Pod with `restartPolicy: Never` and runs the command once. When the container exits with code 0, the Job counts one successful completion and gets the condition `Complete`. The Pod stays, so you can still read its logs.
