#!/bin/bash
kubectl get namespace blog >/dev/null 2>&1 || kubectl create namespace blog
helm uninstall my-blog -n blog --ignore-not-found >/dev/null
helm install my-blog oci://ghcr.io/stefanprodan/charts/podinfo --version 6.16.0 -n blog \
  --set ui.message="Welcome to my blog" --set ui.color="#2f855a" >/dev/null
exit 0
