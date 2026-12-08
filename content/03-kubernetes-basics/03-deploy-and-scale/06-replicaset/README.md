Write a ReplicaSet and see what it does with a pod that is already there. A ReplicaSet keeps a fixed number of pods running. A Deployment creates one for each version of its pod template, so you rarely write one yourself, but every Deployment you scale works through one. Read more in [ReplicaSet](https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/).

## Requirements

- Namespace: `{{ns}}`
- Create a ReplicaSet `{{rs}}` with {{replicas}} replicas. Its pods carry the label `app={{app}}` and run `nginx:1.29-alpine`.
- In the end, exactly {{replicas}} pods carry the label `app={{app}}`. Each runs nginx, belongs to `{{rs}}` and is ready.

## Also try

These steps are not checked:

- Delete one pod of the ReplicaSet and watch a new one start: `kubectl get pods -n {{ns}} -w`.
- Change the image in the ReplicaSet with `kubectl edit`. The running pods keep the old image, because a ReplicaSet only creates missing pods. A Deployment would roll them.
