#!/bin/bash
set -e
mkdir -p ~/exercise
rm -f ~/exercise/important_pods.txt
deploy() { # name replicas labels...
  local name=$1 replicas=$2; shift 2
  local labels="app: $name"
  for l in "$@"; do labels="$labels, $l"; done
  cat <<YAML
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: $name
  namespace: chaos
spec:
  replicas: $replicas
  selector:
    matchLabels:
      app: $name
  template:
    metadata:
      labels: {$labels}
    spec:
      terminationGracePeriodSeconds: 1
      containers:
        - name: web
          image: nginx:1.29-alpine
YAML
}
{
  printf 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: chaos\n'
  deploy checkout 2 'important: "true"' 'tier: frontend'
  deploy payments 2 'important: "true"' 'tier: backend'
  deploy recommendations 2 'important: "false"' 'tier: backend'
  deploy newsletter 1 'tier: batch'
  cat <<'YAML'
---
apiVersion: v1
kind: Pod
metadata:
  name: audit-log
  namespace: chaos
  labels:
    app: audit-log
    important: "true"
spec:
  terminationGracePeriodSeconds: 1
  containers:
    - name: web
      image: nginx:1.29-alpine
YAML
} | kubectl apply -f -
