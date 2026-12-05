Bring a failed Helm release back to a working state with a rollback. The release `{{release}}` in the namespace `{{ns}}` was upgraded, and the upgrade failed. Find the reason, then roll the release back to the previous revision.

- Release: `{{release}}`
- Namespace: `{{ns}}`
- After the rollback, the release has the status `deployed` and runs the configuration of revision 1.
