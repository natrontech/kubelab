Create a [Service](https://kubernetes.io/docs/concepts/services-networking/service/) that sends traffic to the `{{app}}` pods.

- Name: `{{app}}`
- Namespace: `{{ns}}`
- Type: `ClusterIP`
- Selects all pods with the label `app={{app}}`
- Port: `8080`, forwarded to port `8080` in the pods

Test it from a temporary pod: `kubectl run tmp -n {{ns}} --rm -it --restart=Never --image=busybox:1.37 -- wget -qO- http://{{app}}:8080`
