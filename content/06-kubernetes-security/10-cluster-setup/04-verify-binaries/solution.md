```bash
cd /root/k8s-binaries
sha512sum -c SHA512SUMS
```

One line says `FAILED`: `{{bad}}`. Delete it and check again:

```bash
rm {{bad}}
sha512sum -c SHA512SUMS --ignore-missing
```

`sha512sum -c` reads lines of the form `<checksum>  <file name>`, computes the checksum of each file again and compares. It exits with a non-zero status if any file fails. `--ignore-missing` skips the binary you deleted.

The release site publishes one `.sha512` file per binary, with the checksum alone. Compare it with the local file like this:

```bash
v=v1.37.3
curl -sLO https://dl.k8s.io/$v/bin/linux/amd64/kubelet.sha512
echo "$(cat kubelet.sha512)  kubelet" | sha512sum -c
```

Or by eye: `sha512sum kubelet` next to `cat kubelet.sha512`. Use the version and the architecture of the binary you have. `kubelet --version` and `kubectl version --client` show the version when you are unsure.

A checksum only proves that the file is the one the checksum belongs to. It is worth as much as its source: a mirror that can change a binary can also change the checksum next to it. Take checksums from `dl.k8s.io` over HTTPS, or verify the release signatures, which Kubernetes signs with [cosign](https://kubernetes.io/docs/tasks/administer-cluster/verify-signed-artifacts/).
