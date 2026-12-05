```bash
kubectl describe service {{svc}} -n {{ns}}
kubectl get pods -n {{ns}} --show-labels
kubectl set selector service {{svc}} -n {{ns}} application=demo1
```

The Service selected pods with the label `appilcation=demo1`, but the pods have `application=demo1`. No pod matched, so the Service had no endpoints. With the corrected selector, the endpoints list the three pods. `kubectl edit service {{svc}} -n {{ns}}` works too.
