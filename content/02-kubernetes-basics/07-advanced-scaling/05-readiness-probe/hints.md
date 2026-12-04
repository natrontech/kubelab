A readiness probe belongs to a container in the Pod template, in the field `readinessProbe`. For a plain TCP check, use the `tcpSocket` handler.
---
Generate a manifest and add the probe to the container before you apply it:

```bash
kubectl create deployment web --image=nginx:1.29-alpine --replicas=2 -n web-services --dry-run=client -o yaml > web.yaml
```
---
The container in `web.yaml` needs this block:

```yaml
        readinessProbe:
          tcpSocket:
            port: 80
          initialDelaySeconds: 5
          periodSeconds: 10
```

Apply it with `kubectl apply -f web.yaml` and watch the READY column with `kubectl get pods -n web-services -w`.
