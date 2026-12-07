Find and delete the binding:

```bash
kubectl get clusterrolebindings -o wide | grep -E 'anonymous|unauthenticated'
kubectl delete clusterrolebinding {{crb}}
```

Then turn anonymous authentication off. In `/etc/rancher/k3s/config.yaml`, replace `anonymous-auth=true` with:

```yaml
kube-apiserver-arg:
- anonymous-auth=false
```

```bash
systemctl restart k3s
curl -sk https://127.0.0.1:6443/api/v1/namespaces    # "code": 401
kubectl get nodes                                    # still works
```

Every request passes authentication first and authorization second. With `--anonymous-auth=true`, a request without credentials passes authentication as `system:anonymous`, and RBAC decides. That is why deleting only the binding gives `403 Forbidden`: the API server still accepts the request, and RBAC denies it. With `--anonymous-auth=false`, the request stops at authentication with `401 Unauthorized`, whatever bindings exist.

Do both. The flag closes the door now. Without the binding, nothing is left behind the door if somebody opens it again, for example to make a health check work.

k3s starts the API server with `--anonymous-auth=false` already, so deleting the line works too. On kubeadm, the flag is not set and the default is `true`. There you add `- --anonymous-auth=false` to the command in `/etc/kubernetes/manifests/kube-apiserver.yaml`, and the kubelet restarts the API server. The liveness and readiness probes in that manifest call `/livez` and `/readyz` without credentials. With anonymous authentication off they get 401, and the kubelet restarts the API server again and again. Newer Kubernetes versions can allow anonymous requests for a list of paths only, such as `/livez`, `/readyz` and `/healthz`, with an `anonymous` section in an [AuthenticationConfiguration](https://kubernetes.io/docs/reference/access-authn-authz/authentication/#anonymous-authenticator-configuration) file. Check what the exam asks for before you change a kubeadm API server.

By default, only one ClusterRoleBinding names anonymous users: `system:public-info-viewer` lets the group `system:unauthenticated` read `/version`, `/livez`, `/readyz` and `/healthz`. Any other binding to `system:anonymous` or `system:unauthenticated` deserves a close look.
