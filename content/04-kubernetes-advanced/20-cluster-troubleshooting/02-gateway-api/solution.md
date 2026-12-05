```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: {{gateway}}
  namespace: gateway-{{site}}
spec:
  gatewayClassName: traefik
  listeners:
  - name: http
    protocol: HTTP
    port: 8000
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: {{site}}
  namespace: gateway-{{site}}
spec:
  parentRefs:
  - name: {{gateway}}
  hostnames:
  - {{site}}.kubelab.test
  rules:
  - backendRefs:
    - name: {{site}}-web
      port: {{port}}
```

Apply it with `kubectl apply -f gateway.yaml`, then check both objects:

```bash
kubectl get gateway,httproute -n gateway-{{site}}
curl -H 'Host: {{site}}.kubelab.test' http://$(kubectl get svc traefik -n kube-system -o jsonpath='{.spec.clusterIP}')/
```

The GatewayClass `traefik` belongs to the Traefik controller that k3s installs. Traefik turns each Gateway listener into routes on one of its entry points, matched by port. Its HTTP entry point `web` listens on port 8000 inside the pod, and the Service `traefik` maps port 80 to it. A listener on port 80 has no matching entry point, so the Gateway reports `PortUnavailable` and never becomes `Programmed`.

The HTTPRoute joins the Gateway through `parentRefs`. Its `hostnames` field limits it to requests with the Host header `{{site}}.kubelab.test`, so Traefik answers other host names with 404. A route from another namespace could only attach if the listener allowed it in `allowedRoutes`. The default is the Gateway's own namespace, which is why the Gateway and the route live side by side here.
