#!/bin/bash
set -eu
kubectl get deployments -n castle
kubectl scale deployment knights -n castle --replicas=3
