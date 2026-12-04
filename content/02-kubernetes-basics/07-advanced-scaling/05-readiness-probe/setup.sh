#!/bin/bash
kubectl get namespace web-services >/dev/null 2>&1 || kubectl create namespace web-services
kubectl delete deployment web -n web-services --ignore-not-found
exit 0
