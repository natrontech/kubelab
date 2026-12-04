#!/bin/bash
kubectl get namespace zoo >/dev/null 2>&1 || kubectl create namespace zoo
kubectl delete pod lion -n zoo --ignore-not-found --now
exit 0
