```bash
podman logs {{name}} | grep 'access code'
podman exec {{name}} sh -c 'echo 123456 > /app/{{file}}'
podman exec {{name}} cat /app/{{file}}
```

Use the number from your logs instead of `123456`.

`podman logs` prints what the main process of a container wrote to its standard output and error. Add `-f` to follow new lines as they arrive.

`podman exec` runs a second process in a container that is already running. The redirect `>` must run inside the container, so the command goes through `sh -c`. Without it, your own shell would write the file in your environment. The file lives in the container's writable layer: it is gone when you remove the container.
