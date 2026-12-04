```bash
helm version
helm version --template '{{.Version}}' > ~/exercise/helm_version.txt
```

`helm version` prints a struct with build details. `--template` renders that struct with a Go template, and `{{.Version}}` picks just the version field. Many Helm and kubectl commands support templates like this, which is handy in scripts.
