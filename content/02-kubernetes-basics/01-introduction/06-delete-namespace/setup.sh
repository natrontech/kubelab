#!/bin/bash
set -e
if [ "$(kubectl get namespace hello -o jsonpath='{.status.phase}' 2>/dev/null)" = Terminating ]; then
  kubectl wait --for=delete namespace/hello --timeout=60s
fi
kubectl create namespace hello --dry-run=client -o yaml | kubectl apply -f -
kubectl -n hello create configmap greeting --from-literal=message=hello --dry-run=client -o yaml | kubectl apply -f -
