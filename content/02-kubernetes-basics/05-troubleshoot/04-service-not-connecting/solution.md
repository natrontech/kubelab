```bash
kubectl describe service frontend -n images
kubectl get pods -n images --show-labels
kubectl set selector service frontend -n images application=demo1
```

The Service selected pods with the label `appilcation=demo1`, but the pods have `application=demo1`. No pod matched, so the Service had no endpoints. With the corrected selector, the endpoints list the three pods. `kubectl edit service frontend -n images` works too.
