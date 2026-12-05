```bash
podman run -d --name {{registry}} -p {{port}}:5000 registry:3
podman tag localhost/{{app}}:{{tag}} localhost:{{port}}/{{app}}:{{tag}}
podman push --tls-verify=false localhost:{{port}}/{{app}}:{{tag}}
podman rmi localhost:{{port}}/{{app}}:{{tag}}
podman pull --tls-verify=false localhost:{{port}}/{{app}}:{{tag}}
curl localhost:{{port}}/v2/{{app}}/tags/list
```

`podman tag` adds a second name to the same image: nothing is copied. The name `localhost:{{port}}/{{app}}:{{tag}}` tells `podman push` where to send the image. The registry stores each layer once, plus a manifest that lists the layers under the tag `{{tag}}`.

`podman rmi` removes only the name you give while the image has other names. The pull asks the registry for the manifest and downloads the layers you do not have yet.

A registry on the internet uses HTTPS. `--tls-verify=false` allows plain HTTP for this one command. To trust a registry for good, add it to a file in `/etc/containers/registries.conf.d/` with `insecure = true`. Kubernetes nodes pull images from registries the same way, by the registry part of the image name.
