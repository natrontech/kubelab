A Deployment keeps old ReplicaSets as revisions. The `kubectl rollout` command can show this history and go back to an earlier revision.
---
Look at the history first:

```bash
kubectl rollout history deployment myapp -n api
```

Add `--revision=2` to see the details of one revision. Then use the `undo` subcommand.
---
Roll back to the previous revision and watch the Pods come back:

```bash
kubectl rollout undo deployment myapp -n api
kubectl rollout status deployment myapp -n api
```
