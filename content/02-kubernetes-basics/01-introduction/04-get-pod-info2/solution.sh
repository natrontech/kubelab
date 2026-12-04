#!/bin/bash
set -e
kubectl describe pod myapp53 -n prod-data | grep Image:
kubectl get pod myapp53 -n prod-data -o jsonpath='{.spec.containers[0].image}' > ~/exercise/pod_image.txt
cat ~/exercise/pod_image.txt
