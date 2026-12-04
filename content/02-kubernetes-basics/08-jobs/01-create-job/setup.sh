#!/bin/bash
kubectl get namespace updates >/dev/null 2>&1 || kubectl create namespace updates
kubectl delete job update-servers -n updates --ignore-not-found
exit 0
