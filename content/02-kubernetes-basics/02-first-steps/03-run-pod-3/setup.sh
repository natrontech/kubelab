#!/bin/bash
set -e
kubectl create namespace app3 --dry-run=client -o yaml | kubectl apply -f -
kubectl -n app3 delete pod hungry-server --ignore-not-found --now
