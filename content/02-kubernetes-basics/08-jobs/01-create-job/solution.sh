#!/bin/bash
kubectl create job update-servers -n updates --image=busybox:1.37 -- echo "Updating servers"
