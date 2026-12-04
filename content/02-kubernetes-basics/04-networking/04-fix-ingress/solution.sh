#!/bin/bash
set -eu
kubectl patch ingress hello -n dev4 --type=json -p '[
  {"op": "replace", "path": "/spec/rules/0/http/paths/0/backend/service/name", "value": "backend"},
  {"op": "replace", "path": "/spec/rules/0/http/paths/0/backend/service/port/number", "value": 8080}
]'
