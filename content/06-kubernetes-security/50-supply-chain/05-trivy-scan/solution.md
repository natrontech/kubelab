List the images, then scan each one for CRITICAL vulnerabilities:

```bash
kubectl -n vuln-{{team}} get deployments -o custom-columns='NAME:.metadata.name,IMAGE:.spec.template.spec.containers[*].image'
crictl images
trivy image --image-src containerd --scanners vuln --severity CRITICAL docker.io/library/nginx:1.29.1-alpine
trivy image --image-src containerd --scanners vuln --severity CRITICAL docker.io/library/redis:6.0.5-alpine
trivy image --image-src containerd --scanners vuln --severity CRITICAL docker.io/library/httpd:2.4.46-alpine
trivy image --image-src containerd --scanners vuln --severity CRITICAL registry.k8s.io/pause:3.10
```

containerd stores an image under its full name: `nginx:1.29.1-alpine` in a pod spec is `docker.io/library/nginx:1.29.1-alpine`. Trivy finds the image in containerd only by that name. The pod status shows it too, in `.status.containerStatuses[].image`.

`nginx:1.29.1-alpine`, `redis:6.0.5-alpine` and `httpd:2.4.46-alpine` each have CRITICAL vulnerabilities. `registry.k8s.io/pause:3.10` has none:

```bash
kubectl -n vuln-{{team}} delete deployment frontend sessions proxy
```

`nginx:1.29.1-alpine` looks current, but some of its Alpine packages got CRITICAL advisories after the image was built. Judge an image by its scan, never by how new its tag looks. A scan is a snapshot of the database on that day: an image without findings today can have some next month.

Trivy finds the operating system in an image (here Alpine), reads its package database and compares every package version with the advisories. The pause image is one static binary without a package database, so Trivy has nothing to match. For the same reason, Trivy cannot see a vulnerable binary that no package database lists, such as the shell in a `busybox` image.

`--scanners vuln` skips the scan for secrets in files, which is the slow part for large images. With `--exit-code 1`, Trivy exits with 1 when it finds anything at the chosen severity, which suits a loop or a CI pipeline:

```bash
for img in $(kubectl -n vuln-{{team}} get pods -o jsonpath='{.items[*].status.containerStatuses[*].image}'); do
  trivy image --image-src containerd --scanners vuln --severity CRITICAL --exit-code 1 --quiet "$img" >/dev/null || echo "$img"
done
```

Check the output before you delete anything: a failed scan also exits with 1. On a kubeadm cluster with containerd, Trivy reads images the same way. Point `CONTAINERD_ADDRESS` at `/run/containerd/containerd.sock` there.
