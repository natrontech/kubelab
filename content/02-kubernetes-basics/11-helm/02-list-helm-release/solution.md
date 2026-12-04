```bash
helm ls -n podinfo
helm ls -n podinfo -o json | jq -r '.[0] | [.name, .namespace, .revision, .chart, .app_version] | join(",")' > ~/exercise/helm_release.txt
```

You can also type the line by hand from the `helm ls` output, for example `podinfo,podinfo,3,podinfo-6.17.0,6.17.0`.

Bonus:

```bash
helm get manifest podinfo -n podinfo > current.yaml
helm get manifest podinfo -n podinfo --revision 2 > revision-2.yaml
diff revision-2.yaml current.yaml
```

Helm stores every revision of a release as a Secret in the release namespace. That is why `helm ls` needs `-n`, and why `helm get manifest --revision` can show what an older revision applied. The diff shows that only `replicas` changed from 2 to 3.
