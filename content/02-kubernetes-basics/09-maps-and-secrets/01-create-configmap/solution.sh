#!/bin/bash
kubectl create configmap webserver-data -n blue --from-literal=background=red --from-literal=title=hello
