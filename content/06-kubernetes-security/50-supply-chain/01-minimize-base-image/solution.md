```bash
cd /root/{{app}}
cat > Dockerfile <<'EOF'
FROM busybox:1.37
COPY app.sh /app/app.sh
USER 65534
CMD ["/app/app.sh"]
EOF
podman build -t {{app}}:{{tag}} .
podman images localhost/{{app}}
podman run --rm {{app}}:{{tag}}
```

`debian:latest` is about 146 MB: a package manager, a C library, coreutils and dozens of other packages. Each one can carry a vulnerability that a scanner reports and that you have to patch. `busybox:1.37` is about 4 MB. One binary provides `sh`, `id` and the other basic commands, and that is all the script needs. `alpine:3.22` (about 9 MB) works too.

The tag `1.37` pins the version. `FROM debian:latest`, or `FROM debian` without a tag, builds on whatever the registry holds today, so two builds of the same Dockerfile can differ. A tag can still move to a new patch release. A digest like `busybox:1.37@sha256:...` pins the exact image.

`USER 65534` runs the app as `nobody`. A number works better than a name: with `runAsNonRoot: true` in a Pod, the kubelet can only prove that a numeric user is not root. It refuses to start an image with `USER nobody` unless the Pod sets `runAsUser`. `app.sh` keeps its mode 755 from the build directory, so no `RUN chmod` is needed. A `RUN` after `USER` would run as `nobody` and could not change files that `COPY` created as root.
