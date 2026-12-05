Write a Kustomize overlay that deploys the base in `~/exercise/kustomize-{{app}}/base` as the `{{env}}` environment, and apply it.

A [Kustomize](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/) base holds manifests that several environments share. An overlay is a directory with its own `kustomization.yaml`. It lists the base as a resource and declares only what differs. `kubectl apply -k <dir>` builds the overlay and applies the result.

- Overlay directory: `~/exercise/kustomize-{{app}}/overlays/{{env}}`
- Namespace: `kustomize-{{env}}` (it already exists)
- Name prefix: `{{env}}-`, so the Deployment and the Service are called `{{env}}-{{app}}`
- Label `env: {{env}}` on the Deployment and the Service
- Replicas: `{{replicas}}`, all ready
- Leave the files in `base` unchanged. Other environments use them too.
