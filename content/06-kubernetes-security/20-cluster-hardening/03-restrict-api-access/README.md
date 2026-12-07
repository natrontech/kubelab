Anyone who reaches the API server of this cluster can read it without credentials. Close that door: the API server rejects requests without credentials, and no binding grants anything to anonymous users.

Try it. This request sends no token and no client certificate, and still returns the ConfigMaps of `api-{{team}}`:

```bash
curl -sk https://127.0.0.1:6443/api/v1/namespaces/api-{{team}}/configmaps
```

Two layers let it through. The API server runs with [anonymous authentication](https://kubernetes.io/docs/reference/access-authn-authz/authentication/#anonymous-requests), so it treats a request without credentials as the user `system:anonymous` in the group `system:unauthenticated`. Then a ClusterRoleBinding gives that user a ClusterRole.

- A request without credentials gets `401 Unauthorized`.
- No ClusterRoleBinding grants anything to `system:anonymous`, or to the group `system:unauthenticated` beyond the default `system:public-info-viewer`.
- kubectl still works with your admin credentials.

On this cluster, k3s runs the API server. Its flags go into `/etc/rancher/k3s/config.yaml` under `kube-apiserver-arg`, without the leading dashes, and `systemctl restart k3s` applies them. If k3s does not come back, `journalctl -u k3s -n 50` shows the flag it rejects. On a kubeadm cluster, like the one in the exam, the same flag goes into `/etc/kubernetes/manifests/kube-apiserver.yaml`.
