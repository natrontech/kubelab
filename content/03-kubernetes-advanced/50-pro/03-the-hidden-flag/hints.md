Start with `kubectl get all,configmaps -n enigma-realm`. `kubectl exec <pod> -- <command>` runs a command inside a container, for example `cat`.

---

Read each fragment with `kubectl -n enigma-realm exec fragment1-pod -- cat /tmp/fragment.txt`, and the same for pods 2 and 3. Read the encrypted flag with `-o jsonpath='{.data.encrypted-flag}'`. Decrypt with the same `openssl enc` options plus `-d`.

---

```bash
ns=enigma-realm
k1=$(kubectl -n $ns exec fragment1-pod -- cat /tmp/fragment.txt)
k2=$(kubectl -n $ns exec fragment2-pod -- cat /tmp/fragment.txt)
k3=$(kubectl -n $ns exec fragment3-pod -- cat /tmp/fragment.txt)
kubectl -n $ns get configmap cipher-map -o jsonpath='{.data.encrypted-flag}' \
  | openssl enc -d -aes-256-cbc -pbkdf2 -a -A -pass "pass:$k1-$k2-$k3"
```

Redirect the output to `~/exercise/flag.txt`.
