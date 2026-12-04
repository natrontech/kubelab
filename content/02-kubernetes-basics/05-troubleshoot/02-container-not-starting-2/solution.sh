#!/bin/bash
set -eu
kubectl patch pod messenger -n test --subresource resize \
  -p '{"spec":{"containers":[{"name":"web","resources":{"requests":{"memory":"64Mi"}}}]}}'
