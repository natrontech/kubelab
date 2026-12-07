Someone downloaded the Kubernetes server binaries to `/root/k8s-binaries` from a mirror, not from the official release site. Before anything installs them, verify every binary against the checksums the release published, and delete each one that does not match.

A changed binary looks like the real one: same name, nearly the same size, and it still runs. Only a [checksum](https://kubernetes.io/releases/download/#binaries) from a source you trust shows the difference. Kubernetes publishes a SHA-512 checksum next to every binary.

- `/root/k8s-binaries/SHA512SUMS` holds the published SHA-512 checksums, one line per binary.
- Delete every binary in `/root/k8s-binaries` whose checksum does not match.
- Leave the binaries that match where they are, unchanged.

The files in this lab are small stand-ins with the names of the real binaries. The checksums work the same way.

On the exam and in real life, take the checksums from the release site, never from the mirror that served the binary. For the kubelet of version `v1.37.3`, that is:

```bash
curl -L https://dl.k8s.io/v1.37.3/bin/linux/amd64/kubelet.sha512
```

The file holds only the checksum, without a file name.
