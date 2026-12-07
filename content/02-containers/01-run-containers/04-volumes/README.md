Store data in a named volume, so it outlives the container that wrote it, and share it read-only with another container. Read more in [podman volume create](https://docs.podman.io/en/latest/markdown/podman-volume-create.1.html).

Files a container writes to its own file system are gone when you remove the container. A volume exists on its own. You can mount it into one container after another, or into several at once.

## Requirements

- Create a volume named `{{volume}}`.
- Run a container from `busybox:1.37` that mounts `{{volume}}` at `/data` and writes the word `{{word}}` to `/data/note.txt`. Then remove that container.
- Run a container named `{{reader}}` from `busybox:1.37` that keeps running and mounts `{{volume}}` at `/data`, read-only.
- At the end, `{{reader}}` is the only container that uses `{{volume}}`.

## Also try

These steps are not checked:

- Find where the volume lives on disk with `podman volume inspect {{volume}}`.
- Try `podman exec {{reader}} touch /data/x` and read the error.
