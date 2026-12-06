A fresh cluster trusts too much: every pod reaches every other pod and the cloud's metadata endpoint, and a few control plane flags can undo the defaults. This module closes those gaps the way the CKS exam asks for: NetworkPolicies that deny by default, TLS at the Ingress, checksums for the binaries you install, and a CIS benchmark run with kube-bench to find weak settings.

## You will learn how to
- Deny all traffic in a namespace and allow only the connections an app needs
- Block pods from the cloud metadata endpoint and keep their other egress
- Serve an Ingress over HTTPS with a TLS Secret
- Verify downloaded Kubernetes binaries against their published checksums
- Find and fix CIS benchmark failures with kube-bench
