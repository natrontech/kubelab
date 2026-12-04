Save this manifest as `service.yaml` and apply it with `kubectl apply -f service.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: hello
  namespace: dev2
spec:
  type: ClusterIP
  selector:
    app: hello
  ports:
  - name: http
    port: 8080
    targetPort: 8080
```

`kubectl expose deployment hello -n dev2 --port=8080 --target-port=8080` creates the same Service in one command.

The selector `app: hello` matches both pods, so the Service gets two endpoints. Traffic to port `8080` of the Service goes to `targetPort` 8080 in a pod, where nginx listens.
