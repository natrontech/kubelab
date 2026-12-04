```bash
kubectl version --client
kubectl version --client | awk '/Client Version/ {print $NF}' > ~/exercise/kubectl_client_version.txt
```

`--client` skips the call to the API server and prints only the local binary's version. `awk` picks the last field of the `Client Version:` line, which is the version string. kubectl supports API servers up to one minor version older or newer than itself, so this number matters when you debug odd behaviour.
