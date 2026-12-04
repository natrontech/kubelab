#!/bin/bash
kubectl get namespace news >/dev/null 2>&1 || kubectl create namespace news
kubectl delete cronjob daily-run -n news --ignore-not-found
exit 0
