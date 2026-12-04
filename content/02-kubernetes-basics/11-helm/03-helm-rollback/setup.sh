#!/bin/bash
kubectl get namespace frontend >/dev/null 2>&1 || kubectl create namespace frontend
helm uninstall frontend -n frontend --ignore-not-found >/dev/null

tmp=$(mktemp -d)
helm pull oci://ghcr.io/stefanprodan/charts/podinfo --version 6.17.0 -d "$tmp" >/dev/null
chart="$tmp/podinfo-6.17.0.tgz"
helm install frontend "$chart" -n frontend >/dev/null
# This upgrade fails on purpose: the CPU request is higher than the CPU limit.
helm upgrade frontend "$chart" -n frontend --set resources.requests.cpu=100m --set resources.limits.cpu=10m >/dev/null 2>&1
rm -rf "$tmp"
exit 0
