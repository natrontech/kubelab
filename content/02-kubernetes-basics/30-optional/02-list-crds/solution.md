```bash
kubectl get crds
kubectl explain ingressroutes.traefik.io
kubectl get crds --no-headers | wc -l > ~/exercise/crd_count.txt
```

k3s installs CRDs for Traefik, its Helm controller and the Gateway API. Once a CRD exists, its custom resources work with `kubectl get`, `describe` and `explain` like built-in types. A controller that watches them gives them their behaviour.
