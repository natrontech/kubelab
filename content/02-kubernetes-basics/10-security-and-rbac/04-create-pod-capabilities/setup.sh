#!/bin/bash
kubectl get namespace time >/dev/null 2>&1 || kubectl create namespace time
kubectl delete pod clock -n time --ignore-not-found --now
exit 0
