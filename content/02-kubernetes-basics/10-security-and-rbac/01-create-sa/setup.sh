#!/bin/bash
kubectl get namespace management >/dev/null 2>&1 || kubectl create namespace management
kubectl delete serviceaccount helpdesk -n management --ignore-not-found
exit 0
