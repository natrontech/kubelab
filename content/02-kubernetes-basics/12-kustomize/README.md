Kustomize changes plain Kubernetes manifests without templates. A base holds the shared manifests. An overlay points at the base and lists what differs: namespace, names, replicas, patches and generated ConfigMaps. `kubectl apply -k` builds the result and applies it.

## You will learn how to
- Build an overlay over a base
- Patch a Deployment from an overlay
- Generate a ConfigMap that rolls out a Deployment when it changes
