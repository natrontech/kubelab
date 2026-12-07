Find where {{dev}} gets root rights:

```bash
id {{dev}}
grep -rn {{dev}} /etc/sudoers /etc/sudoers.d/
```

`id` lists the group `sudo`, and `/etc/sudoers.d/90-{{dev}}` holds a rule that lets {{dev}} run any command as root without a password. Take away both:

```bash
gpasswd -d {{dev}} sudo
rm /etc/sudoers.d/90-{{dev}}
```

Either one alone leaves root rights behind. A group change applies at the next login, so a session that is already open keeps the group until it ends. On a node with the `sudo` program, `sudo -l -U {{dev}}` should now say that {{dev}} is not allowed to run sudo. If you edit a rule file instead of deleting it, use `visudo -f <file>`: it checks the syntax before it saves, and one broken file in `/etc/sudoers.d/` stops sudo for everyone.

Then lock the service account:

```bash
usermod -s /usr/sbin/nologin -L {{svcuser}}
getent passwd {{svcuser}}
passwd -S {{svcuser}}
```

`/usr/sbin/nologin` prints a message and exits, so a login as {{svcuser}} never gets a shell. `-L` puts a `!` in front of the password hash in `/etc/shadow`, and `passwd -S` shows the status `L`. Neither change stops the job: cron and systemd start a service account's processes without a login. Do both, because each one covers a different way in. A locked password does not stop an SSH key in `~/.ssh/authorized_keys`. A `nologin` shell does not stop a password from opening an SSH tunnel with `ssh -N`, which runs no shell at all.

Deleting either user would be too much. {{dev}} still needs to log in, and files and processes owned by {{svcuser}} would lose their owner.
