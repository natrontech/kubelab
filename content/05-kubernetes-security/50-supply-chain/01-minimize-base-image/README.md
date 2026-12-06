The image of the app `{{app}}` builds on a full Debian and runs the app as root. Rebuild it as `{{app}}:{{tag}}` on a small base image with a fixed version, and run the app as a user other than root.

Every package in a base image is one more thing to patch and one more tool for an attacker who gets into the container. The app is a single shell script: it needs `/bin/sh` and `id`, nothing else. Docker's [best practices](https://docs.docker.com/build/building/best-practices/) explain how to choose a base image and why to pin its version.

The app and its Dockerfile are in `/root/{{app}}`.

- Change `/root/{{app}}/Dockerfile` and build it with Podman as `{{app}}:{{tag}}`.
- The image is smaller than 20 MB.
- The base image has a fixed version tag. `latest` or no tag at all does not count.
- The image runs the app as a user other than root.
- `podman run --rm {{app}}:{{tag}}` still prints `{{app}} is ready`.
