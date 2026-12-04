#!/bin/bash
set -eu
kubectl delete persistentvolume my-logs --ignore-not-found
