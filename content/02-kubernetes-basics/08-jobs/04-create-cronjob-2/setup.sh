#!/bin/bash
kubectl get namespace alarm >/dev/null 2>&1 || kubectl create namespace alarm
kubectl delete cronjob get-up -n alarm --ignore-not-found
exit 0
