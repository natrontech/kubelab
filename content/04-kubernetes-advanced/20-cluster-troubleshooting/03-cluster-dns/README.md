Since a colleague changed the cluster DNS this morning, the pods in `coredns-{{svc}}` cannot resolve any name. Find the broken cluster component and repair it without losing what your colleague wanted.

k3s runs the API server, scheduler and controller manager inside its own process, but cluster add-ons such as [CoreDNS](https://kubernetes.io/docs/tasks/administer-cluster/dns-debugging-resolution/) run as ordinary pods in `kube-system`. When one of them fails, workloads in every namespace notice. CoreDNS reads its configuration, the Corefile, from a ConfigMap. k3s owns the ConfigMap `coredns` and writes it again whenever k3s starts. Your own additions go into the ConfigMap `coredns-custom`.

While CoreDNS is broken, no pod in your lab resolves names, so other exercises fail too. Fix it before you move on, use the solution, or stop the lab and choose **Start fresh**.

- The pod `client` in `coredns-{{svc}}` resolves the Service `{{svc}}` again.
- Your colleague's goal still works: `client` resolves `registry.{{corp}}` to `10.20.30.{{octet}}`.

Test from the pod with:

```bash
kubectl exec -n coredns-{{svc}} client -- nslookup {{svc}}.coredns-{{svc}}.svc.cluster.local
```
