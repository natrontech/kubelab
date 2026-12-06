```bash
podman network create {{net}}
podman run -d --name {{server}} --network {{net}} nginx:1.29-alpine
podman run -d --name {{client}} --network {{net}} busybox:1.37 sleep infinity
podman exec {{client}} wget -qO- http://{{server}}
```

`--network {{net}}` attaches each container to the network. Podman gives each container an address on `{{net}}` and registers its name in the network's DNS server, so `{{server}}` resolves to the nginx container. Traffic between containers on one network needs no published port: `-p` is only for traffic from outside the container network.

The default command of busybox is `sh`, which exits at once when no terminal is attached. With `sleep infinity`, `{{client}}` keeps running and you can `exec` into it.
