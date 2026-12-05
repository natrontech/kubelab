```bash
kubectl get pod api -n {{server}} -o wide
kubectl get pod api -n {{server}} -o jsonpath='{.status.podIP}' > /root/exercise/api-ip
kubectl exec -n {{client}} probe -- nc -z -w 2 $(cat /root/exercise/api-ip) {{port}}   # fails
kubectl exec -n {{server}} api -- nc -z 127.0.0.1 {{port}}                             # works: api listens
kubectl describe networkpolicy api-ingress -n {{server}}
kubectl get namespace {{client}} --show-labels
kubectl label namespace {{client}} team={{team}}
kubectl exec -n {{client}} probe -- nc -z -w 2 $(cat /root/exercise/api-ip) {{port}} && echo connected
```

The pod network itself was fine: pods reach each other by IP across namespaces. The NetworkPolicy `api-ingress` selects `api`, so `api` only accepts traffic its rule allows: TCP port {{port}} from namespaces with the label `team={{team}}`. The namespace `{{client}}` had the team under the key `owner`, so the `namespaceSelector` did not match.

k3s enforces NetworkPolicies with kube-router, which rejects a blocked packet. The client then reports `Connection refused`, as if nothing listened on the port. That is why the test from inside `api` matters: it proves the application listens, so something between the pods blocks the traffic. Other network plugins drop blocked packets instead, and the connection times out.

Adding the label fixes the cause and keeps the policy: `scanner` lives in a namespace without the label and stays out. Deleting the policy would also connect `probe`, but it would open `api` to every pod in the cluster.
