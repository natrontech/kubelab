#!/bin/bash
kubectl get namespace blue >/dev/null 2>&1 || kubectl create namespace blue
kubectl delete configmap webserver-data -n blue --ignore-not-found
exit 0
