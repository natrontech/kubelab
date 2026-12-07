Decide who may read, change and run a file. Every file has an owner, a group and a mode with read, write and execute bits for the owner, the group and everyone else. The files are in `/srv/permissions`. Read more in [GNU Coreutils: File permissions](https://www.gnu.org/software/coreutils/manual/html_node/File-permissions.html).

The setup created the user `{{user}}` and the group `{{group}}`.

## Requirements

- Set the mode of `db.conf` to `{{octal}}`. Use the octal notation.
- Make `deploy.sh` executable for its owner, its group and others. Use the symbolic notation. Then run it with `./deploy.sh`.
- Make `{{user}}` the owner and `{{group}}` the group of `app.log`.
- Others may neither list nor enter the directory `private`. You keep full access.

## Also try

- Run `ls -l` before and after each change and compare the first column.
- Print the mode as a number with `stat -c '%a %A %U:%G' db.conf`.
- Run `runuser -u {{user}} -- cat /srv/permissions/db.conf` before and after your change. `runuser` runs one command as another user, so you see what your modes mean for them.
