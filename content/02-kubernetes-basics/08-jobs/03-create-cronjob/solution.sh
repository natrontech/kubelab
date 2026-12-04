#!/bin/bash
kubectl create cronjob daily-run -n news --image=busybox:1.37 --schedule="0 8 * * *" -- date
