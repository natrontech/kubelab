```bash
cd /root/sbom
podman pull nginx:1.29.1-alpine
podman save -o nginx.tar nginx:1.29.1-alpine
bom generate --image-archive nginx.tar --format json --output {{app}}.spdx.json
jq -r '.packages[] | select(.name == "{{pkg}}") | .versionInfo' {{app}}.spdx.json > {{pkg}}.txt
cat {{pkg}}.txt
```

`podman save` writes the image with all its layers into one tar file. `bom generate --image-archive` unpacks it and reads the package database of the operating system in it, here Alpine's `apk` database. Every package becomes an entry in `.packages`, with `name` and `versionInfo`. bom also adds one package for the image itself and one for each layer.

`--format json` writes SPDX 2.3 as JSON, which `jq` can query. `--format tag-value` writes the same data as `Key: Value` lines, which `grep` reads well. To see the whole tree at a glance:

```bash
bom document outline {{app}}.spdx.json
```

In a tag-value SBOM, `grep -A10 'PackageName: {{pkg}}$' FILE | grep PackageVersion` finds the same version.

The version is what a scanner compares with the advisory. `nginx:1.29.1-alpine` is a fixed release, so the SBOM stays the same each time you build it. With a moving tag like `nginx:1.29-alpine`, today's SBOM would describe a different image next month. Keep the SBOM next to the exact image digest it describes.
