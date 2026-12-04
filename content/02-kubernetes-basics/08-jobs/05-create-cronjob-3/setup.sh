#!/bin/bash
kubectl get namespace development >/dev/null 2>&1 || kubectl create namespace development
kubectl delete cronjob release -n development --ignore-not-found
exit 0
