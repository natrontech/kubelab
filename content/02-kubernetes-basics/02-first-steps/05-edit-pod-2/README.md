Rename the container of a running pod. Most of a pod's spec cannot change after creation, so you have to replace the pod with a new one. Read more in [kubectl replace](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_replace/).

## Requirements

- Pod: `frontend` in the namespace `{{ns}}`
- Rename its container from `part1` to `{{container}}`.
- Keep everything else: the pod name, the image and all labels.
- The new pod is running.
