#!/bin/bash
kubectl get namespace pink >/dev/null 2>&1 || kubectl create namespace pink
kubectl delete pod simple-pod -n pink --ignore-not-found --now
kubectl delete configmap web-server-data -n pink --ignore-not-found
kubectl create configmap web-server-data -n pink --from-literal=background=red --from-literal=title=hello
exit 0
