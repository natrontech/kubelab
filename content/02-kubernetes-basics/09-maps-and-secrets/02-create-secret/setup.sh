#!/bin/bash
kubectl get namespace orange >/dev/null 2>&1 || kubectl create namespace orange
kubectl delete secret db-config -n orange --ignore-not-found
exit 0
