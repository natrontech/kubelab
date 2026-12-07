The pod `server` runs a small web server. It answers with a random number and the address the request came from, for example `4711 for 10.42.0.9`. Use the pod `client` to fetch that answer through the Service `server`, and save it to a file. Read more in [DNS for Services and Pods](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/).

- Namespace: `{{ns}}`
- Call the Service `server` on port `{{port}}` from inside the pod `client`.
- File: `/root/output.txt` on your terminal, not inside the pod
- Content: the line the server answered to `client`
