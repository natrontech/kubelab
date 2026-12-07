```bash
podman volume create {{volume}}
podman run --name writer -v {{volume}}:/data busybox:1.37 sh -c 'echo {{word}} > /data/note.txt'
podman rm writer
podman run -d --name {{reader}} -v {{volume}}:/data:ro busybox:1.37 sleep infinity
podman exec {{reader}} cat /data/note.txt
```

`-v {{volume}}:/data` mounts the volume at `/data`, so the file lands in the volume, not in the container. The writer exits as soon as `sh` is done, and `podman rm` deletes it. The volume stays, and the next container that mounts it reads the same file. `--rm` removes a container as soon as it exits, so you skip the extra `podman rm`.

`:ro` mounts the volume read-only. `{{reader}}` sees the data but cannot change it: `touch /data/x` fails with `Read-only file system`. Use it when a container only consumes data, such as a web server that serves files another job builds. Kubernetes has the same switch: `readOnly: true` on a `volumeMount`.

`podman inspect {{reader}}` lists the mounts under `Mounts`, with `"RW": false` for this one. If you name a volume in `-v` that does not exist yet, Podman creates it for you. `podman volume rm {{volume}}` deletes the volume and its data, and refuses while a container still uses it.
