The namespace `vuln-{{team}}` runs four Deployments. Scan the image of each one with Trivy and delete every Deployment whose image has at least one vulnerability of severity `CRITICAL`.

[Trivy](https://trivy.dev/latest/docs/target/container_image/) lists the packages in an image and looks each one up in a vulnerability database. On this lab it reads the images straight from k3s's containerd, the same images the pods run, so it pulls nothing. Your shell already sets `CONTAINERD_ADDRESS` and `CONTAINERD_NAMESPACE` for that. Add `--image-src containerd` to `trivy image`, and give it the full image name that containerd stores, like `docker.io/library/busybox:1.37` for `busybox:1.37`.

- Every Deployment in `vuln-{{team}}` whose image has a CRITICAL vulnerability is deleted.
- Every other Deployment in `vuln-{{team}}` keeps running.

The first scan downloads the vulnerability database, about 150 MB, in about a minute. Later scans reuse it and run much faster. Your shell sets `TRIVY_DB_REPOSITORY` to ghcr.io, because Trivy's default source is out of reach from this lab.
