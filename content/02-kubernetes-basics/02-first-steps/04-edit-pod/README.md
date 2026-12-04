Add a label to a pod that is already running. Labels are key-value pairs that Services, Deployments and `kubectl get -l` use to select pods.

## Requirements

- Pod: `wordpress` in the namespace `shop`
- New label: `security=404`
- Keep the pod running. Labels can change without recreating it.
