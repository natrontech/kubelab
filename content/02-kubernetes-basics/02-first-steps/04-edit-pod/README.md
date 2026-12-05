Add a label to a pod that is already running. Labels are key-value pairs that Services, Deployments and `kubectl get -l` use to select pods. Read more in [kubectl label](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_label/).

## Requirements

- Pod: `{{pod}}` in the namespace `{{ns}}`
- New label: `security={{code}}`
- Keep the pod running. Labels can change without recreating it.
