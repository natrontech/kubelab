```bash
helm ls -n frontend
helm history frontend -n frontend
helm rollback frontend 1 -n frontend
helm ls -n frontend
```

The description of revision 2 in `helm history` shows the reason: the upgrade set a CPU request of `100m` and a CPU limit of `10m`. The API server rejects a request that is higher than its limit, so Helm marked the revision as `failed`.

`helm rollback` takes the manifests and values of revision 1 and applies them as a new revision 3. Helm never rewrites old revisions, so the history still shows what went wrong. Without a revision number, `helm rollback` goes back one revision.
