#!/bin/bash
set -eu
kubectl get services -n dev --no-headers | wc -l > /root/services.txt
