#!/bin/bash
set -e
kubectl get nodes
kubectl get nodes --no-headers | wc -l > ~/exercise/clusterinfo.txt
cat ~/exercise/clusterinfo.txt
