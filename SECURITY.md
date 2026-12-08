# Security policy

Report vulnerabilities privately: open the repository's **Security** tab and choose **Report a vulnerability**, or go straight to <https://github.com/natrontech/kubelab/security/advisories/new>. Do not open a public issue.

We keep you updated until the fix ships and credit you in the release notes if you want.

## Scope

- The web app, the lab plane (`services/lab`) and the learner image (`images/env`).
- Escapes from a learner VM into the control plane, another learner's VM or the cloud project are in scope.
- Root inside your own learner VM is by design and not a finding.

Only the latest release is supported.
