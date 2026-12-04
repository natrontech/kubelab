Add a second log sidecar to the Pod `counter`. The Pod in the namespace `counting-service` has a main container that writes two log files and one sidecar that streams the first file. Inspect the Pod first and find out how the sidecar reads the file.

- Pod: `counter` in the namespace `counting-service`
- New container name: `count-log-2`
- Image: `busybox:1.37`
- Arguments: `[/bin/sh, -c, 'tail -n+1 -F /var/log/2.log']`
- The new container needs access to the same `/var/log` directory as the other containers.

When it works, `kubectl logs -n counting-service counter -c count-log-2` shows the lines of `/var/log/2.log`.
