```bash
ns=enigma-realm
kubectl -n $ns get all,configmaps
k1=$(kubectl -n $ns exec fragment1-pod -- cat /tmp/fragment.txt)
k2=$(kubectl -n $ns exec fragment2-pod -- cat /tmp/fragment.txt)
k3=$(kubectl -n $ns exec fragment3-pod -- cat /tmp/fragment.txt)
kubectl -n $ns get configmap cipher-map -o jsonpath='{.data.encrypted-flag}' \
  | openssl enc -d -aes-256-cbc -pbkdf2 -a -A -pass "pass:$k1-$k2-$k3" > ~/exercise/flag.txt
```

`kubectl exec` runs `cat` inside each container and returns its output. The JSONPath query prints the raw ConfigMap value without quotes. openssl derives the AES key from the password with PBKDF2, so the fragments must be joined in the same order and with the same separator as during encryption.
