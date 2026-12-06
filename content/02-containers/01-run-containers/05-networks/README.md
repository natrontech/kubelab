Put two containers on a network you create, so one reaches the other by its name. Read more in [podman network create](https://docs.podman.io/en/latest/markdown/podman-network-create.1.html).

On the default network, containers cannot look up each other's names. On a network you create, Podman runs a DNS server that answers with the names of the containers on it.

## Requirements

- Create a network named `{{net}}`.
- Run `nginx:1.29-alpine` in the background as `{{server}}` on `{{net}}`. It needs no published port.
- Run `busybox:1.37` in the background as `{{client}}` on `{{net}}`. Give it a command that keeps it running, for example `sleep infinity`.
- `{{client}}` reaches nginx at `http://{{server}}`. Try it with `wget` inside `{{client}}`.

## Also try

These steps are not checked:

- List the networks with `podman network ls`.
- Look up the address of `{{server}}` from `{{client}}` with `podman exec {{client}} nslookup {{server}}`.
