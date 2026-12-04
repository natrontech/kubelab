#!/bin/bash
set -eu
kubectl get pod snow -n winter -o yaml > snow.yaml
sed -i 's#/data-dir/wrong-data.txt#/data-dir/data.txt#' snow.yaml
kubectl replace --force -f snow.yaml
