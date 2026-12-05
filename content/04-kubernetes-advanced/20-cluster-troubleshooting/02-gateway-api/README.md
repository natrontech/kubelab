The Service `{{site}}-web` in `gateway-{{site}}` has no way in from outside the cluster yet. Publish it for the host name `{{site}}.kubelab.test` with a Gateway and an HTTPRoute.

The [Gateway API](https://kubernetes.io/docs/concepts/services-networking/gateway/) splits what an Ingress does into roles. A GatewayClass names the controller that does the work, here Traefik. A Gateway asks that controller for a listener: a protocol and a port. An HTTPRoute attaches to a Gateway and says which requests go to which Service.

- Gateway `{{gateway}}` in `gateway-{{site}}`, class `traefik`, one HTTP listener. Traefik only accepts a listener on a port where it has an entry point: use port `8000`, its `web` entry point.
- An HTTPRoute in `gateway-{{site}}` attached to `{{gateway}}` sends requests for `{{site}}.kubelab.test` to the Service `{{site}}-web` on port `{{port}}`.
- Requests for other host names do not reach `{{site}}-web`.

Traefik's Service `traefik` in `kube-system` takes the traffic on port 80 and passes it to the `web` entry point. Test your route from the node:

```bash
curl -H 'Host: {{site}}.kubelab.test' http://$(kubectl get svc traefik -n kube-system -o jsonpath='{.spec.clusterIP}')/
```
