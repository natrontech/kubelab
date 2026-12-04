You need three objects in `team-a`. kubectl has a `create` subcommand for each of them: `serviceaccount`, `role` and `rolebinding`.
---
`kubectl create role` takes `--verb` and `--resource`. `kubectl create rolebinding` takes `--role` and `--serviceaccount=<namespace>:<name>`. Test the result with:

```bash
kubectl auth can-i get pods -n team-a --as=system:serviceaccount:team-a:pod-reader
```
---
```bash
kubectl create serviceaccount pod-reader -n team-a
kubectl create role pod-role -n team-a --verb=get,list,create,update,delete --resource=pods
kubectl create rolebinding pod-role-binding -n team-a --role=pod-role --serviceaccount=team-a:pod-reader
```
