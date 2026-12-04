#!/bin/bash
mkdir -p ~/exercise
rm -f ~/exercise/helm_release.txt
kubectl get namespace podinfo >/dev/null 2>&1 || kubectl create namespace podinfo
helm uninstall podinfo -n podinfo --ignore-not-found >/dev/null

# Pull the chart once, then install it and upgrade it twice.
tmp=$(mktemp -d)
helm pull oci://ghcr.io/stefanprodan/charts/podinfo --version 6.17.0 -d "$tmp" >/dev/null
chart="$tmp/podinfo-6.17.0.tgz"
helm install podinfo "$chart" -n podinfo >/dev/null
helm upgrade podinfo "$chart" -n podinfo --set replicaCount=2 >/dev/null
helm upgrade podinfo "$chart" -n podinfo --set replicaCount=3 >/dev/null
rm -rf "$tmp"
exit 0
