The pod `server` runs a small web server that returns a random number. Use the pod `client` to fetch that number through the Service `server`, and save it to a file. Read more in [DNS for Services and Pods](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/).

- Namespace: `{{ns}}`
- Call the Service `server` on port `{{port}}` from inside the pod `client`.
- File: `/root/output.txt` on your terminal, not inside the pod
- Content: only the number
