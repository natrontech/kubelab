Find out which version of the kubectl client you use and save it to a file. The client is the `kubectl` binary on your machine. The server is the Kubernetes API of the cluster. Read more in [kubectl version](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_version/).

## Requirements

- Save the kubectl **client** version to `~/exercise/kubectl_client_version.txt`.
- The output of `kubectl version --client` counts, and so does the bare version, such as `v1.30.2`.

## Also try

- Cut the output down to the bare version with `awk`.
- Run `kubectl version` without `--client`. Compare the client and the server version.
