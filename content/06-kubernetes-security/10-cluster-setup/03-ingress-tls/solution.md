```bash
kubectl -n tls-{{app}} create secret tls {{secret}} \
  --cert=/root/ingress-tls/{{app}}.crt --key=/root/ingress-tls/{{app}}.key
```

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{app}}
  namespace: tls-{{app}}
spec:
  ingressClassName: traefik
  tls:
  - hosts:
    - {{app}}.kubelab.test
    secretName: {{secret}}
  rules:
  - host: {{app}}.kubelab.test
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: {{app}}
            port:
              number: {{port}}
```

```bash
kubectl apply -f ingress.yaml
ip=$(kubectl -n kube-system get svc traefik -o jsonpath='{.spec.clusterIP}')
curl --cacert /root/ingress-tls/{{app}}.crt --resolve {{app}}.kubelab.test:443:$ip https://{{app}}.kubelab.test/
openssl s_client -connect $ip:443 -servername {{app}}.kubelab.test </dev/null 2>/dev/null | openssl x509 -noout -subject -dates
```

`kubectl create secret tls` builds a Secret of type `kubernetes.io/tls` with the keys `tls.crt` and `tls.key`, and it refuses a key that does not belong to the certificate. If a Secret holds such a pair anyway, Traefik falls back to its default certificate.

A `tls` entry only lists hosts and the Secret. The host must also have a rule, otherwise the Ingress sends no traffic anywhere. The host in `tls` must match the host in the rule and the name in the certificate's `subjectAltName`, which `openssl x509 -noout -ext subjectAltName` shows.

`--resolve` makes curl connect to Traefik's IP while it still sends `{{app}}.kubelab.test` as the SNI name and the `Host` header. Traefik picks the certificate by SNI and the route by host. `openssl s_client -servername` does the same for the handshake alone. Without `-servername`, Traefik answers with its default certificate, `TRAEFIK DEFAULT CERT`.

A short form creates the same Ingress:

```bash
kubectl -n tls-{{app}} create ingress {{app}} --class=traefik --rule="{{app}}.kubelab.test/*={{app}}:{{port}},tls={{secret}}"
```

With ingress-nginx, the Ingress is the same with `ingressClassName: nginx`. For a host with TLS, ingress-nginx also redirects plain HTTP to HTTPS by default.
