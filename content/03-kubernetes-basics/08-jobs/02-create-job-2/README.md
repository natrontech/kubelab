Write a Job manifest that runs its task {{completions}} times, {{parallelism}} Pods at a time. `kubectl create job` has no flags for this, so you need YAML. Read more in [Jobs](https://kubernetes.io/docs/concepts/workloads/controllers/job/#parallel-jobs).

- Name: `{{job}}`
- Namespace: `{{ns}}`
- Image: `busybox:1.37`
- Command: a shell command of your choice that exits with code 0, for example `echo "Updating web"`
- Completions: `{{completions}}`
- Parallelism: `{{parallelism}}`
- The Job must complete successfully.
