#!/bin/bash
set -e
kubectl version --client
kubectl version --client | awk '/Client Version/ {print $NF}' > ~/exercise/kubectl_client_version.txt
cat ~/exercise/kubectl_client_version.txt
