Write a Job manifest that runs its task three times, two Pods at a time. `kubectl create job` has no flags for this, so you need YAML.

- Name: `update-web`
- Namespace: `updates-dev`
- Image: `busybox:1.37`
- Command: a shell command of your choice that exits with code 0, for example `echo "Updating web"`
- Completions: `3`
- Parallelism: `2`
- The Job must complete successfully.
