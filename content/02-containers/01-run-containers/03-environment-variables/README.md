Configure an app in a container with environment variables. Read more in [podman run](https://docs.podman.io/en/latest/markdown/podman-run.1.html) under `--env`.

The image `localhost/kubelab-demo:1` holds a small web app. It listens on port 8080 and answers with its version and a message:

```
kubelab-demo 1 on 3f2c1a9b8e7d
Hello from KubeLab
```

The variable `VERSION` sets the version and `MESSAGE` sets the message.

## Requirements

- Run a container named `{{name}}` from `localhost/kubelab-demo:1` in the background.
- Set `VERSION` to `{{version}}` and `MESSAGE` to `Hello from {{city}}`.
- Publish the app's port 8080 on port {{port}}.

## Also try

These steps are not checked:

- Fetch the page with `curl localhost:{{port}}`.
- List the environment of the container with `podman inspect {{name}} | jq '.[0].Config.Env'`. `podman exec {{name}} env` fails here: the image holds only the app, no `env` command.
