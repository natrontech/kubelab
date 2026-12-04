#!/bin/bash
kubectl get namespace sky >/dev/null 2>&1 || kubectl create namespace sky
kubectl delete pod fly -n sky --ignore-not-found --now
kubectl delete serviceaccount bird -n sky --ignore-not-found
exit 0
