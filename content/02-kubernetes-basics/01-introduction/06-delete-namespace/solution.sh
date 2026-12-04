#!/bin/bash
set -e
kubectl get configmaps -n hello
kubectl delete namespace hello
kubectl get namespaces
