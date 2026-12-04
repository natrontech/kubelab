`kubectl describe pod myapplication -n prod` shows the state of each container. Read the Events at the bottom.

---

The image name of one container has a typo, so the image cannot be pulled. You can change the image of a container in a running pod with `kubectl set image`.

---

```bash
kubectl set image pod/myapplication -n prod web=nginx:1.29-alpine
```
