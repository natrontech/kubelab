#!/bin/bash
set -eu
kubectl rollout resume deployment cold -n winter
