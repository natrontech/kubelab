```bash
kubectl version --client > ~/exercise/kubectl_client_version.txt
cat ~/exercise/kubectl_client_version.txt
```

`--client` skips the call to the API server and prints only the local binary's version. `>` writes the output to the file. For the bare version, pick the last field of the `Client Version:` line:

```bash
kubectl version --client | awk '/Client Version/ {print $NF}'
```

kubectl supports API servers up to one minor version older or newer than itself, so this number matters when you debug odd behavior.
