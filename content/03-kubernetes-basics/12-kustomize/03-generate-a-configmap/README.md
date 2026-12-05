The site `{{app}}` still serves "coming-soon". The new page is ready in `~/exercise/kustomize-{{app}}/index.html`. Let Kustomize generate the ConfigMap `{{app}}-page` from that file, and apply the directory so the pods serve the new page.

A [`configMapGenerator`](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/) builds a ConfigMap from files or literals. Kustomize appends a hash of the content to the name, for example `{{app}}-page-7h2c4k9t5m`, and updates every reference to it. New content gives a new name, so the Deployment's pod template changes and Kubernetes rolls out new pods.

- Directory: `~/exercise/kustomize-{{app}}`, applied to the namespace `kustomize-{{app}}`
- Replace the hand-written `configmap.yaml` with a generator named `{{app}}-page` that reads `index.html`.
- Do not change `deployment.yaml`. It refers to `{{app}}-page`, and Kustomize fills in the hashed name.
- The rollout finishes, and the Service `{{app}}` answers with the content of `index.html`.
