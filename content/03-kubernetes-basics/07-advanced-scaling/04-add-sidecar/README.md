Add a second log sidecar to the Pod `{{pod}}`. The Pod in the namespace `{{ns}}` has a main container that writes two log files and one sidecar that streams the first file. Inspect the Pod first and find out how the sidecar reads the file. Read more in [Logging Architecture](https://kubernetes.io/docs/concepts/cluster-administration/logging/).

- Pod: `{{pod}}` in the namespace `{{ns}}`
- New container name: `count-log-2`
- Image: `busybox:1.37`
- Arguments: `[/bin/sh, -c, 'tail -n+1 -F /var/log/2.log']`
- The new container needs access to the same `/var/log` directory as the other containers.

When it works, `kubectl logs -n {{ns}} {{pod}} -c count-log-2` shows the lines of `/var/log/2.log`.
