#!/bin/bash
set -euo pipefail
ns=enigma-realm
kubectl -n $ns get all,configmaps
kubectl -n $ns wait --for=condition=Ready pod/fragment1-pod pod/fragment2-pod pod/fragment3-pod --timeout=120s
k1=$(kubectl -n $ns exec fragment1-pod -- cat /tmp/fragment.txt)
k2=$(kubectl -n $ns exec fragment2-pod -- cat /tmp/fragment.txt)
k3=$(kubectl -n $ns exec fragment3-pod -- cat /tmp/fragment.txt)
kubectl -n $ns get configmap cipher-map -o jsonpath='{.data.encrypted-flag}' \
  | openssl enc -d -aes-256-cbc -pbkdf2 -a -A -pass "pass:$k1-$k2-$k3" > ~/exercise/flag.txt
cat ~/exercise/flag.txt
