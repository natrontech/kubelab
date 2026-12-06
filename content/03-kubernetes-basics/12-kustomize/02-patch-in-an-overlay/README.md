Give the Deployment `{{app}}` a CPU request and a memory limit for production. Make the change with a patch in the prod overlay and apply it.

An overlay changes fields of the base with [patches](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/). A patch names the object it changes and holds only the fields that differ. The base stays the same for every environment.

- Base: `~/exercise/kustomize-{{app}}/base`
- Overlay: `~/exercise/kustomize-{{app}}/overlays/prod`, already applied to the namespace `kustomize-{{app}}`
- Container `web`: CPU request `{{cpu}}`, memory limit `{{mem}}`, written exactly like this
- The rollout finishes with all pods available.
- Leave the files in `base` unchanged.
