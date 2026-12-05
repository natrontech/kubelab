Find a value in the logs of a running container, then change a file inside it. Read more in [podman logs](https://docs.podman.io/en/latest/markdown/podman-logs.1.html).

The container `{{name}}` starts a few workers and prints an access code once. The code is different every time the container starts.

## Requirements

- Find the access code in the logs of `{{name}}`.
- Write the code to `/app/{{file}}` inside the running container `{{name}}`. The file holds only the number.
- Keep `{{name}}` running. Do not restart it: a new start prints a new code.

## Also try

These steps are not checked:

- Print only the last three log lines with `podman logs --tail 3 {{name}}`.
- Open a shell in the container with `podman exec -it {{name}} sh`, look around and leave with `exit`.
