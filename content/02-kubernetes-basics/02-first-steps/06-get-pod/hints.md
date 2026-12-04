`kubectl get pods -n chaos --show-labels` shows every pod with its labels. Counting by hand works, but kubectl can filter for you.

---

The flag `-l key=value` (or `--selector`) keeps only the pods with that label. `--no-headers` and `wc -l` turn the list into a number.

---

```bash
kubectl get pods -n chaos -l important=true --no-headers | wc -l > ~/exercise/important_pods.txt
```
