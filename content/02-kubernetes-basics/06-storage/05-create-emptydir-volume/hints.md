Generate a starting manifest with `kubectl create deployment debugger --image=busybox:1.37 -n dev-team --dry-run=client -o yaml -- sleep 86400`. Then add a `volumes` entry to the pod template and a `volumeMounts` entry to the container.

---

The volume looks like this:

```yaml
volumes:
- name: data
  emptyDir: {}
```

Open a shell in the pod with `kubectl exec -it deploy/debugger -n dev-team -- sh` and write a file, for example `echo hello > /data/hello.txt`.

---

Delete the pod with `kubectl delete pod -n dev-team -l app=debugger`. When the new pod runs, check the file with `kubectl exec deploy/debugger -n dev-team -- ls /data`. Then write your answer with `echo no > /root/survived.txt` or `echo yes > /root/survived.txt`.
