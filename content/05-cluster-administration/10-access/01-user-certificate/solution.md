```bash
cd ~/exercise/user-cert
openssl req -new -newkey rsa:2048 -nodes -keyout {{user}}.key -subj "/CN={{user}}" -out {{user}}.csr

cat <<EOF | kubectl apply -f -
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata:
  name: {{user}}
spec:
  request: $(base64 -w0 {{user}}.csr)
  signerName: kubernetes.io/kube-apiserver-client
  usages: [client auth]
EOF

kubectl certificate approve {{user}}
kubectl get csr {{user}} -o jsonpath='{.status.certificate}' | base64 -d > {{user}}.crt
kubectl create rolebinding {{user}}-view -n {{ns}} --clusterrole=view --user={{user}}
```

`openssl req` writes the key and a request with the subject `CN={{user}}`. The request goes into the CertificateSigningRequest base64 encoded, on one line. The signer `kubernetes.io/kube-apiserver-client` says what the certificate is for: logging in to the API server. Nothing is signed until an administrator approves the request. After `kubectl certificate approve`, the controller manager signs it with the client CA and writes the certificate to `.status.certificate`.

The certificate proves who `{{user}}` is, but grants nothing. The RoleBinding gives `{{user}}` the ClusterRole `view` in `{{ns}}` only. A ClusterRoleBinding would grant it in every namespace.

Test both parts:

```bash
kubectl auth can-i list pods -n {{ns}} --as={{user}}
kubectl --kubeconfig=/dev/null --server=https://127.0.0.1:6443 \
  --certificate-authority=/var/lib/rancher/k3s/server/tls/server-ca.crt \
  --client-certificate={{user}}.crt --client-key={{user}}.key auth whoami
```

Kubernetes cannot revoke a certificate. It stays valid until it expires, so remove the RoleBinding to take the rights away. On a kubeadm cluster the CAs live in `/etc/kubernetes/pki`. On this k3s node they are in `/var/lib/rancher/k3s/server/tls`.
