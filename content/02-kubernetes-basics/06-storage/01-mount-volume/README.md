Mount a log file from the node into the pod `{{pod}}`.

- Namespace: `{{ns}}`
- Pod: `{{pod}}`
- Volume: name `{{vol}}`, type `hostPath`, path `/var/log/syslog` on the node
- Mount: at `/data/{{file}}` in the container
- The pod must run after your change.
