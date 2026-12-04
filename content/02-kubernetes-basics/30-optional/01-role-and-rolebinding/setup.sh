#!/bin/bash
kubectl get namespace team-a >/dev/null 2>&1 || kubectl create namespace team-a
kubectl delete rolebinding pod-role-binding -n team-a --ignore-not-found
kubectl delete role pod-role -n team-a --ignore-not-found
kubectl delete serviceaccount pod-reader -n team-a --ignore-not-found
exit 0
