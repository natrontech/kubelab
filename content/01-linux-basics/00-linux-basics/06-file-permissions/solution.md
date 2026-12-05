```bash
cd ~/exercise/permissions
chmod {{octal}} db.conf
chmod a+x deploy.sh
./deploy.sh
chown {{user}}:{{group}} app.log
chmod o-rwx private
ls -l
```

Each octal digit is the sum of `r` (4), `w` (2) and `x` (1) for one set: owner, group, others. So `{{octal}}` sets all three sets at once. `a+x` adds the execute bit for all three sets and keeps the other bits, so `deploy.sh` goes from `644` to `755`. `./deploy.sh` only runs when the execute bit is set. `chown` takes `user:group` and changes both. On a directory, `r` lets you list it and `x` lets you enter it, so `o-rwx` closes `private` to everyone but the owner and the group.
