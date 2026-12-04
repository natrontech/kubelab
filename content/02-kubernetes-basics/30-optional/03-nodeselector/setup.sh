#!/bin/bash
kubectl get namespace team-b >/dev/null 2>&1 || kubectl create namespace team-b
kubectl delete deployment webservice -n team-b --ignore-not-found
exit 0
