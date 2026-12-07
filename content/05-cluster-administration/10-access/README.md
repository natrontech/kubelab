Kubernetes has no user objects. A user is whoever presents a certificate that the cluster's client CA signed, and the common name in that certificate is the user name. These exercises issue a certificate through the CertificateSigningRequest API, grant the user rights with RBAC and build a kubeconfig that uses it.

## You will learn how to
- Create a key and a certificate signing request with openssl
- Approve a CertificateSigningRequest and read the signed certificate
- Grant a user rights in one namespace
- Write a kubeconfig with a cluster, a user and a context
