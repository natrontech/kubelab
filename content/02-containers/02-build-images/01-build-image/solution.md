```bash
cd ~/exercise/site
cat > Containerfile <<'EOF'
FROM nginx:1.29-alpine
COPY index.html /usr/share/nginx/html/
EOF
podman build -t {{image}}:{{tag}} .
podman run -d --name {{name}} -p {{port}}:80 localhost/{{image}}:{{tag}}
curl localhost:{{port}}
```

`FROM` takes every layer of `nginx:1.29-alpine`, and `COPY` adds one new layer with your page. The image keeps the start command of nginx, so it needs no `CMD` of its own.

`podman build` looks for a `Containerfile` or `Dockerfile` in the build directory, here `.`. It sends only that directory to the build, so `COPY` cannot read files outside it. `-t {{image}}:{{tag}}` names the image. An image you build has no registry, so Podman puts `localhost/` in front. `podman tag` adds more names to an image later.
