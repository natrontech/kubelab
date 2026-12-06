The Service `{{app}}` in `tls-{{app}}` needs to be reachable over HTTPS at `https://{{app}}.kubelab.test`. Store the certificate in a TLS Secret and publish the Service with an Ingress that terminates TLS.

An [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/#tls) can name a Secret of type `kubernetes.io/tls` for each host. The Ingress controller, here Traefik, presents that certificate to clients that ask for the host name (SNI), decrypts the request and passes it to the Service as plain HTTP. Requests for other host names get Traefik's default certificate.

The team created a key and a certificate for the host:

- `/root/ingress-tls/{{app}}.crt`
- `/root/ingress-tls/{{app}}.key`

Your tasks:

- A Secret `{{secret}}` of type `kubernetes.io/tls` in `tls-{{app}}` holds that certificate and key.
- An Ingress in `tls-{{app}}` with the class `traefik` sends requests for `{{app}}.kubelab.test` to the Service `{{app}}` on port {{port}}, and serves the host over TLS with the Secret `{{secret}}`.

Traefik's Service `traefik` in `kube-system` takes HTTPS on port 443. Test from the node with the certificate as the trusted CA, so `curl` fails if Traefik presents another one:

```bash
ip=$(kubectl -n kube-system get svc traefik -o jsonpath='{.spec.clusterIP}')
curl --cacert /root/ingress-tls/{{app}}.crt --resolve {{app}}.kubelab.test:443:$ip https://{{app}}.kubelab.test/
```
