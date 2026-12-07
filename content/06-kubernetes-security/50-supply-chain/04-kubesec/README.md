The manifest `/root/{{app}}.yaml` gives the app `{{app}}` far more power than it needs. Scan it with kubesec, fix it until kubesec finds no critical issue and scores it at {{score}} points or more, then deploy it.

[kubesec](https://kubesec.io/) reads a manifest without running it. Each risky setting, like a privileged container, is a critical finding that costs points. Each hardening setting, like a read-only root filesystem, adds points. The app in this manifest prints one line every 30 seconds: it needs no access to the node, no privileges and no root.

- The Deployment `{{app}}` runs in the namespace `scan-{{app}}`, and its pod is ready.
- kubesec finds no critical issue in the Deployment.
- kubesec scores the Deployment at {{score}} points or more.

The checks scan the Deployment as the API server stores it, with `kubectl get deployment {{app}} -n scan-{{app}} -o yaml | kubesec scan /dev/stdin`. A scan of your file gives the same result.
