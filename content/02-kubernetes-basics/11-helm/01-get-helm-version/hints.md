`helm version` prints a lot of build information. The part you need is the field `Version`.
---
Run `helm version --help`. One flag lets you choose the output format with a Go template.
---
```bash
helm version --template '{{.Version}}' > ~/exercise/helm_version.txt
```
