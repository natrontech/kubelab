```bash
cd ~/exercise/scratch
cat > Containerfile <<'EOF'
FROM scratch
COPY kubelab-demo /kubelab-demo
ENV VERSION={{version}}
USER 65532
ENTRYPOINT ["/kubelab-demo"]
EOF
podman build -t localhost/{{image}}:{{version}} .
podman run -d --name {{name}} -p {{port}}:8080 \
  --health-cmd '["/kubelab-demo", "-healthcheck"]' \
  localhost/{{image}}:{{version}}
podman healthcheck run {{name}} && echo healthy
curl localhost:{{port}}
```

`scratch` is an empty image. The result holds one file, about 6 MB, and nothing an attacker could use: no shell, no package manager. This works because `kubelab-demo` is static: it needs no libraries from an operating system.

`USER 65532` needs no `/etc/passwd`, because a number is enough. The app does not run as root, even inside the container. `ENTRYPOINT ["/kubelab-demo"]` is the exec form: Podman starts the binary directly. The shell form `ENTRYPOINT /kubelab-demo` would need `/bin/sh`, which the image does not have.

Podman builds images in the OCI format, which has no field for a health check, so it ignores `HEALTHCHECK` with a warning. `--health-cmd` sets the check on the container instead. `podman build --format docker` keeps `HEALTHCHECK` in the image. Podman runs the check on a timer, and `podman ps` shows the result next to the status.
