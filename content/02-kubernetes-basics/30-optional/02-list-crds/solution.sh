#!/bin/bash
mkdir -p ~/exercise
kubectl get crds
kubectl get crds --no-headers | wc -l > ~/exercise/crd_count.txt
