```bash
podman run -d --name {{name}} -p {{port}}:80 nginx:1.29-alpine
podman ps
curl localhost:{{port}}
```

`-d` starts the container detached: Podman prints its id and gives your shell back. Without `--name`, Podman picks a random name. `-p {{port}}:80` forwards port {{port}} of your environment to port 80 in the container: the host port comes first.

The first run pulls the image. `nginx:1.29-alpine` is a short name, and Podman looks it up on Docker Hub as `docker.io/library/nginx:1.29-alpine`. You cannot add a port to an existing container: remove it with `podman rm -f {{name}}` and run it again.
