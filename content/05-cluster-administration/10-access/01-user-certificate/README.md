A new colleague, `{{user}}`, needs read access to the namespace `{{ns}}`. Issue a client certificate for `{{user}}` and grant the access with RBAC.

The API server trusts every client certificate that the cluster's client CA signed. The common name (CN) of the certificate is the user name, and an organization (O) would be a group. You never touch the CA key yourself. You send a request through the [CertificateSigningRequest API](https://kubernetes.io/docs/reference/access-authn-authz/certificate-signing-requests/), an administrator approves it, and the controller manager signs it.

Work in `~/exercise/user-cert`.

- A private key `{{user}}.key` and a signed certificate `{{user}}.crt` for the user `{{user}}`.
- A CertificateSigningRequest named `{{user}}` with the signer `kubernetes.io/kube-apiserver-client`, approved.
- `{{user}}` can read pods in `{{ns}}`. `{{user}}` cannot read other namespaces and cannot delete.
