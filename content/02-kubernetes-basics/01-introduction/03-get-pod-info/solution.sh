#!/bin/bash
set -e
kubectl get pods -n myspace
kubectl get pods -n myspace -o jsonpath='{.items[0].metadata.name}' > ~/exercise/pod_name.txt
cat ~/exercise/pod_name.txt
