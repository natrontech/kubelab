```bash
podman volume create {{volume}}
podman run --name writer -v {{volume}}:/data busybox:1.37 sh -c 'echo {{word}} > /data/note.txt'
podman rm writer
podman run --rm -v {{volume}}:/data busybox:1.37 cat /data/note.txt
```

`-v {{volume}}:/data` mounts the volume at `/data`, so the file lands in the volume, not in the container. The container exits as soon as `sh` is done, and `podman rm` deletes it. The volume stays, and the next container that mounts it reads the same file. `--rm` removes a container as soon as it exits, so you skip the extra `podman rm`.

If you name a volume in `-v` that does not exist yet, Podman creates it for you. `podman volume rm {{volume}}` deletes the volume and its data.
