#!/bin/bash
kubectl get namespace updates-dev >/dev/null 2>&1 || kubectl create namespace updates-dev
kubectl delete job update-web -n updates-dev --ignore-not-found
exit 0
