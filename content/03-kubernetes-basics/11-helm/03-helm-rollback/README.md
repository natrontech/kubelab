Bring a failed Helm release back to a working state with a rollback. The release `{{release}}` in the namespace `{{ns}}` was upgraded, and the upgrade failed. Find the reason, then roll the release back to the previous revision. Read more in [helm rollback](https://helm.sh/docs/helm/helm_rollback/).

- Release: `{{release}}`
- Namespace: `{{ns}}`
- After the rollback, `helm history` shows a new revision with the status `deployed`, and the release runs the configuration of revision 1. Uninstalling and installing again does not count: it starts a new history.
