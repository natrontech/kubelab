Create a Service that sends traffic to the `hello` pods.

- Name: `hello`
- Namespace: `dev2`
- Type: `ClusterIP`
- Selects all pods with the label `app=hello`
- Port: `8080`, forwarded to port `8080` in the pods

Test it from a temporary pod: `kubectl run tmp -n dev2 --rm -it --restart=Never --image=busybox:1.37 -- wget -qO- http://hello:8080`
