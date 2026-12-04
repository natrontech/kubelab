#!/bin/bash
kubectl get namespace world >/dev/null 2>&1 || kubectl create namespace world
kubectl delete deployment appdata -n world --ignore-not-found
exit 0
