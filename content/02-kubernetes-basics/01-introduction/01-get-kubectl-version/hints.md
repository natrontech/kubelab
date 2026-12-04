kubectl has a subcommand that prints versions. By default it shows the client and the server version. You only need the client.

---

`kubectl version --client` prints only the client part. The line `Client Version:` holds the value you need. `>` writes command output to a file.

---

```bash
kubectl version --client | awk '/Client Version/ {print $NF}' > ~/exercise/kubectl_client_version.txt
```
