`helm ls` lists only the releases in the current namespace. Use `-n` to pick another namespace.
---
`helm ls -n podinfo` shows all five fields in its columns. Copy them into the file in the right order and separate them with commas, without spaces.
---
`helm ls` can also print JSON, which `jq` turns into the line you need:

```bash
helm ls -n podinfo -o json | jq -r '.[0] | [.name, .namespace, .revision, .chart, .app_version] | join(",")' > ~/exercise/helm_release.txt
```

For the bonus: `helm get manifest podinfo -n podinfo --revision 2` prints an older revision.
