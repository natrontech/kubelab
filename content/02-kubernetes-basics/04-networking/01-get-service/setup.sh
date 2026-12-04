#!/bin/bash
set -eu
ns=dev
rm -f /root/services.txt
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

# A random number of Services, so the answer differs between runs.
count=$((4 + RANDOM % 5))
for name in $(printf '%s\n' auth billing cache catalog checkout frontend mail queue search | shuf -n "$count"); do
  kubectl create service clusterip "$name" -n dev --tcp=80 >/dev/null
done
