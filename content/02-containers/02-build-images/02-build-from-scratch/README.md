Build the smallest image that runs your app: start from the empty image `scratch` and add one static binary. Read more in the [Dockerfile reference](https://docs.docker.com/reference/dockerfile/).

`~/exercise/scratch` holds `kubelab-demo`, a small web app built as one static binary. It listens on port 8080 and answers with `kubelab-demo <VERSION> on <hostname>`, where `VERSION` comes from the environment. `kubelab-demo -healthcheck` exits with 0 while the app is healthy.

## Requirements

- Write a Containerfile in `~/exercise/scratch` that:
  - starts `FROM scratch`,
  - copies `kubelab-demo` to `/kubelab-demo`,
  - sets the environment variable `VERSION` to `{{version}}`,
  - runs as user `65532`, not as root,
  - starts `/kubelab-demo` as its `ENTRYPOINT`.
- Build it as `localhost/{{image}}:{{version}}`.
- Run a container named `{{name}}` from it in the background. Publish port 8080 on port {{port}}.
- Give `{{name}}` a health check that runs `/kubelab-demo -healthcheck`. Test it with `podman healthcheck run {{name}}`.

The image has no shell. Write commands in JSON form, like `["/kubelab-demo", "-healthcheck"]`. Podman builds OCI images, and the OCI format has no `HEALTHCHECK`: set the health check when you run the container.

## Also try

These steps are not checked:

- Compare the size of your image with `nginx:1.29-alpine` in `podman images`.
- Try `podman exec {{name}} sh`. It fails, because the image has no shell.
