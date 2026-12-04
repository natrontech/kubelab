#!/bin/bash
set -e
mkdir -p ~/exercise
cd ~/exercise
kubectl get pod frontend -n social -o yaml > frontend.yaml
sed -i 's/name: part1$/name: frontend-p1/' frontend.yaml
kubectl replace --force -f frontend.yaml
kubectl -n social wait --for=condition=Ready pod/frontend --timeout=120s
kubectl -n social get pod frontend --show-labels
