#!/bin/bash
set -eu
kubectl create deployment continents --image=redis:8.2-alpine --replicas=7 -n earth
