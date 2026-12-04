#!/bin/bash
set -e
kubectl run simple-pod --image=nginx:1.29-alpine -n app1
kubectl -n app1 wait --for=condition=Ready pod/simple-pod --timeout=120s
kubectl get pods -n app1
