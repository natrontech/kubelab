Generate an SBOM of the image `nginx:1.29.1-alpine` with `bom`, and read from it which version of the package `{{pkg}}` the image ships. A security advisory names `{{pkg}}`, and the team behind `{{app}}` runs this image.

A software bill of materials (SBOM) lists every package in an image with its version. With an SBOM on file, you can answer such a question for every image without starting a container. [SPDX](https://spdx.dev/) is one of the common SBOM formats. [bom](https://kubernetes-sigs.github.io/bom/cli-reference/) is the tool the Kubernetes project uses to build its own SBOMs.

- `/root/sbom/{{app}}.spdx.json` is an SBOM of `nginx:1.29.1-alpine` in SPDX JSON format.
- `/root/sbom/{{pkg}}.txt` holds only the version of `{{pkg}}` as the SBOM lists it, for example `1.2.3-r0`.

On this lab, `bom` cannot pull an image from a registry itself. Pull the image with Podman and give `bom` an image archive instead.
