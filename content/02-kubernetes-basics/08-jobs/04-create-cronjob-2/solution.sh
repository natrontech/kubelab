#!/bin/bash
kubectl create cronjob get-up -n alarm --image=busybox:1.37 --schedule="0 6 * * 1-5" -- echo "Time to get up"
