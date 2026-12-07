Two local accounts on the node `kubelab` have more rights than their jobs need. Cut each one back to what it needs.

- `{{dev}}` is a developer who logs in to read logs. The account must not become root: it leaves the group `sudo`, and no sudoers rule names it. The account and its login stay.
- `{{svcuser}}` runs a nightly job, and nobody logs in as it. It gets no login shell and a locked password. The account stays, because the job runs as it.

[sudo](https://www.sudo.ws/docs/man/sudoers.man/) gives rights in two places. Debian's `/etc/sudoers` lets every member of the group `sudo` run any command as root, and sudo reads more rules from each file in `/etc/sudoers.d/`. Whether a user may log in at all depends on the login shell in `/etc/passwd` and the password in `/etc/shadow`.
