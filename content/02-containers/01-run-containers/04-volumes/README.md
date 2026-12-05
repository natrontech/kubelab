Store data in a named volume, so it outlives the container that wrote it. Read more in [podman volume create](https://docs.podman.io/en/latest/markdown/podman-volume-create.1.html).

Files a container writes to its own file system are gone when you remove the container. A volume exists on its own. You can mount it into one container after another.

## Requirements

- Create a volume named `{{volume}}`.
- Run a container from `busybox:1.37` that mounts `{{volume}}` at `/data` and writes the word `{{word}}` to `/data/note.txt`.
- Remove that container. At the end, no container uses `{{volume}}`, and the file is still in the volume.

## Also try

These steps are not checked:

- Read the file from a new container: `podman run --rm -v {{volume}}:/data busybox:1.37 cat /data/note.txt`.
- Find where the volume lives on disk with `podman volume inspect {{volume}}`.
