#!/bin/bash
helm get values my-blog -n blog
helm upgrade my-blog oci://ghcr.io/stefanprodan/charts/podinfo --version 6.16.0 -n blog \
  --reuse-values --set image.tag=6.17.0 --set replicaCount=2
