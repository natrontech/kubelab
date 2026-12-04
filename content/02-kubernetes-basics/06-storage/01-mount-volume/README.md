Mount a log file from the node into the pod `logger`.

- Namespace: `logs`
- Pod: `logger`
- Volume: name `logger-volume`, type `hostPath`, path `/var/log/syslog` on the node
- Mount: at `/data/access.log` in the container
- The pod must run after your change.
