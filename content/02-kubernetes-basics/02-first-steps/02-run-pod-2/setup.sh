#!/bin/bash
set -e
kubectl create namespace app2 --dry-run=client -o yaml | kubectl apply -f -
kubectl -n app2 delete pod simple-pod --ignore-not-found --now
