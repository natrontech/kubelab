#!/bin/bash
set -e
kubectl -n chaos wait --for=condition=Available deployment --all --timeout=120s
kubectl get pods -n chaos -l important=true
kubectl get pods -n chaos -l important=true --no-headers | wc -l > ~/exercise/important_pods.txt
cat ~/exercise/important_pods.txt
