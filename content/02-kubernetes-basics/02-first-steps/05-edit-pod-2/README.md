Rename the container of a running pod. Most of a pod's spec cannot change after creation, so you have to replace the pod with a new one.

## Requirements

- Pod: `frontend` in the namespace `social`
- Rename its container from `part1` to `frontend-p1`.
- Keep everything else: the pod name, the image and all labels.
- The new pod is running.
