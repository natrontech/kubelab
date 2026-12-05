Package a web page into your own image: start from nginx, add the page, then build, tag and run the image. Read more in [podman build](https://docs.podman.io/en/latest/markdown/podman-build.1.html).

The page is `~/exercise/site/index.html`. nginx serves files from `/usr/share/nginx/html`.

## Requirements

- Write a Containerfile in `~/exercise/site`. It starts from `nginx:1.29-alpine` and copies `index.html` into `/usr/share/nginx/html/`. A file named `Dockerfile` works too.
- Build the image with the name `{{image}}` and the tag `{{tag}}`. Podman calls images you build `localhost/{{image}}:{{tag}}`.
- Run a container named `{{name}}` from your image in the background. Publish its port 80 on port {{port}}.

## Also try

These steps are not checked:

- List your images with `podman images`.
- Show the layers of your image with `podman history localhost/{{image}}:{{tag}}`. Your `COPY` is the newest layer, on top of the nginx layers.
