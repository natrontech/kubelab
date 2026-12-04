`kubectl create configmap` can take key-value pairs directly on the command line, one flag per pair.
---
The flag is `--from-literal=<key>=<value>`. Use it twice.
---
```bash
kubectl create configmap webserver-data -n blue --from-literal=background=red --from-literal=title=hello
kubectl describe configmap webserver-data -n blue
```
