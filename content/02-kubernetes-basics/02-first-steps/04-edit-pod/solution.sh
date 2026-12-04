#!/bin/bash
set -e
kubectl label pod wordpress security=404 -n shop
kubectl get pod wordpress -n shop --show-labels
