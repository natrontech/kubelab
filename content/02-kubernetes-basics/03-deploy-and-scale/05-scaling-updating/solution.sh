#!/bin/bash
set -eu
kubectl scale deployment hot -n summer --replicas=3
kubectl set image deployment/hot -n summer summer=nginx:1.29-alpine
kubectl rollout status deployment/hot -n summer --timeout=180s
