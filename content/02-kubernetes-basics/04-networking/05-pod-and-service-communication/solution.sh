#!/bin/bash
set -eu
kubectl wait --for=condition=Ready pod/server pod/client -n exercise --timeout=120s
kubectl exec client -n exercise -- wget -qO- http://server:1234 > /root/output.txt
