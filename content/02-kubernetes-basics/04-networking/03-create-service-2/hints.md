Create the pod first. `kubectl run` creates a single pod and gives it a label that a Service can select. Look at the Ingress with `kubectl describe ingress -n dev3` to see which Service and port it expects.

---

`kubectl expose pod <pod-name>` creates a Service that selects the pod by its labels. Use `--name` to choose the Service name and `--port` for the port.

---

```bash
kubectl run web -n dev3 --image=nginx:1.29-alpine --port=80
kubectl expose pod web -n dev3 --name=webserver --port=80
curl -H 'Host: dev3.kubelab.local' http://localhost/
```
