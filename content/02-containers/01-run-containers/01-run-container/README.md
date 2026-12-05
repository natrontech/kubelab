Start the nginx web server in a container and reach it from your environment. Read more in [podman run](https://docs.podman.io/en/latest/markdown/podman-run.1.html).

Your environment runs Podman. The `docker` command works too: it runs Podman with the same options. Every command in this course works with either name.

## Requirements

- Run a container named `{{name}}` from the image `nginx:1.29-alpine`.
- It runs in the background, so your shell stays free.
- Publish the container's port 80 on port {{port}} of your environment.

## Also try

These steps are not checked:

- List the running containers with `podman ps`.
- Fetch the page with `curl localhost:{{port}}`.
- List all containers, stopped ones included, with `podman ps -a`.
