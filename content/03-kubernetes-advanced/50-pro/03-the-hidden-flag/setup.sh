#!/bin/bash
set -euo pipefail
ns=enigma-realm
mkdir -p ~/exercise
rm -f ~/exercise/flag.txt
kubectl create namespace $ns --dry-run=client -o yaml | kubectl apply -f -
# Each run creates a new key and flag, so the old pods and ConfigMap go first.
kubectl -n $ns delete pod fragment1-pod fragment2-pod fragment3-pod --ignore-not-found --grace-period=0 --force 2>/dev/null
kubectl -n $ns delete configmap cipher-map --ignore-not-found

fragments=("$(openssl rand -hex 8)" "$(openssl rand -hex 8)" "$(openssl rand -hex 8)")
key="${fragments[0]}-${fragments[1]}-${fragments[2]}"
flag="K8S-ENIGMA-$(openssl rand -hex 4 | tr a-f A-F)"
cipher=$(printf '%s\n' "$flag" | openssl enc -aes-256-cbc -pbkdf2 -salt -a -A -pass "pass:$key")
# The check compares a hash, so the flag itself is not stored anywhere.
kubectl annotate namespace $ns --overwrite kubelab.io/flag-sha256="$(printf '%s' "$flag" | sha256sum | cut -d' ' -f1)"

for i in 1 2 3; do
  kubectl apply -f - <<YAML
apiVersion: v1
kind: Pod
metadata:
  name: fragment$i-pod
  namespace: $ns
  labels:
    app: enigma
spec:
  terminationGracePeriodSeconds: 1
  containers:
    - name: keeper
      image: busybox:1.37
      command: ["sh", "-c", "echo ${fragments[$((i - 1))]} > /tmp/fragment.txt && exec sleep 86400"]
YAML
done
kubectl -n $ns create configmap cipher-map --from-literal=encrypted-flag="$cipher"
