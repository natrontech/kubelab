#!/bin/bash
kubectl get namespace purple >/dev/null 2>&1 || kubectl create namespace purple
kubectl delete pod simple-pod -n purple --ignore-not-found --now
kubectl delete secret web-server-secrets -n purple --ignore-not-found
kubectl create secret generic web-server-secrets -n purple --from-literal=username=alpha-beta --from-literal=password=supersecret55
exit 0
