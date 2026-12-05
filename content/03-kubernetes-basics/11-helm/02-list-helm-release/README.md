Inspect an installed Helm release and write its key data to a file. A release named `{{release}}` is installed in the namespace `{{ns}}` and has been upgraded a few times. Read more in [helm list](https://helm.sh/docs/helm/helm_list/).

- File: `~/exercise/helm_release.txt`
- Format: `NAME,NAMESPACE,REVISION,CHART,APP VERSION` on one line, for example `wordpress,dev-team,1,wordpress-10.0.0,5.6.2`

**Bonus:** Compare the manifest of the current revision with the revision before it.
