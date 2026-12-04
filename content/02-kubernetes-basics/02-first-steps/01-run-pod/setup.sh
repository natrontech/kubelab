#!/bin/bash
set -e
kubectl create namespace app1 --dry-run=client -o yaml | kubectl apply -f -
kubectl -n app1 delete pod simple-pod --ignore-not-found --now
