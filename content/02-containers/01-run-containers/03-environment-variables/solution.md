```bash
podman run -d --name {{name}} \
  -e VERSION={{version}} \
  -e MESSAGE="Hello from {{city}}" \
  -p {{port}}:8080 \
  localhost/kubelab-demo:1
curl localhost:{{port}}
```

Each `-e NAME=value` adds one variable to the container's environment. The quotes keep `Hello from {{city}}` together as one value. Without them, the shell splits the value, and Podman reads `from` as the image name.

The environment is fixed when Podman creates the container. To change a value, remove the container with `podman rm -f {{name}}` and run it again. With many variables, `--env-file` reads them from a file with one `NAME=value` per line.
