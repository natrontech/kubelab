#!/bin/bash
set -eu
kubectl run web -n dev3 --image=nginx:1.29-alpine --port=80
kubectl expose pod web -n dev3 --name=webserver --port=80
