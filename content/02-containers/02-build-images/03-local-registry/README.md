Run your own registry, push an image to it and pull the image back. Read more in [podman push](https://docs.podman.io/en/latest/markdown/podman-push.1.html).

A registry stores images and hands them out. The first part of an image name says which registry holds it: `localhost:{{port}}/{{app}}:{{tag}}` lives in the registry on port {{port}} of your environment. The image `localhost/{{app}}:{{tag}}` is already built.

## Requirements

- Run `registry:3` in the background as `{{registry}}`. The registry listens on port 5000: publish it on port {{port}}.
- Give `localhost/{{app}}:{{tag}}` the name `localhost:{{port}}/{{app}}:{{tag}}` and push it to your registry.
- Remove `localhost:{{port}}/{{app}}:{{tag}}` from your local images, then pull it back from your registry.

Your registry speaks plain HTTP. Podman expects HTTPS, so add `--tls-verify=false` when you push and pull.

## Also try

These steps are not checked:

- List the repositories in your registry with `curl localhost:{{port}}/v2/_catalog`.
- Run `podman images` and compare the image ids of `localhost/{{app}}` and `localhost:{{port}}/{{app}}`.
