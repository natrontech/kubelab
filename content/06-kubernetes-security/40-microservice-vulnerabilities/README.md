A workload that gets broken into should give the attacker as little as possible: no root, no extra kernel access, no readable secrets on disk. These exercises limit what pods may do with Pod Security Admission, protect Secrets in the datastore with encryption at rest, and isolate untrusted pods from the node's kernel with gVisor.

## You will learn how to
- Enforce the restricted Pod Security Standard and fix a Deployment to match it
- Encrypt Secrets at rest and re-encrypt the ones that already exist
- Run pods in the gVisor sandbox with a RuntimeClass
