`kubectl create secret` has subcommands for different Secret types. For plain key-value pairs, use the `generic` type.
---
`kubectl create secret generic` takes the same `--from-literal=<key>=<value>` flag as `kubectl create configmap`. If you write YAML instead, put plain text values under `stringData`, or base64-encoded values under `data`.
---
```bash
kubectl create secret generic db-config -n orange --from-literal=USERNAME=admin --from-literal=PASSWORD=supersafe
```
