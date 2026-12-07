Find the program that holds the port, its file and the unit that starts it:

```bash
ss -tlnp 'sport = :{{port}}'
ls -l /proc/<pid>/exe
systemctl status <pid>
```

`ss` shows `users:(("{{svc}}",pid=...))`. The link `/proc/<pid>/exe` points to `/usr/local/sbin/{{svc}}`, and `systemctl status` names the unit `{{svc}}.service`. Stop and disable the unit, then delete the program and the unit file:

```bash
systemctl disable --now {{svc}}.service
rm /usr/local/sbin/{{svc}} /etc/systemd/system/{{svc}}.service
systemctl daemon-reload
ss -tlnp 'sport = :{{port}}'
```

The unit has `Restart=always`, so `kill` alone does not help: systemd starts the program again a moment later. `systemctl stop` ends it until the next boot. `systemctl disable` removes the link in `multi-user.target.wants` that starts it at boot. `--now` does both in one command. Once the program and its unit file are gone, nobody can start the service again by accident.

A service installed from a package goes away with `apt purge <package>`, which removes the program, its unit and its configuration. `dpkg -S <file>` names the package that owns a file. Here it finds none: files under `/usr/local` never come from a package.

To review a node, `ss -tulpn` also lists UDP sockets, and `systemctl list-units --type=service --state=running` lists every running service.
