Helm keeps every revision of a release. `helm history` lists them with their status and a description, which includes the error of a failed upgrade.
---
Run `helm history frontend -n frontend` and read the description of revision 2. Then look at `helm rollback --help`.
---
```bash
helm rollback frontend 1 -n frontend
helm ls -n frontend
```
