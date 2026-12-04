#!/bin/bash
set -eu
kubectl set image pod/myapplication -n prod web=nginx:1.29-alpine
