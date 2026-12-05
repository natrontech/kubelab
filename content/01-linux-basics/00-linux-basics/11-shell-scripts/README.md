Write your own command as a shell script and set up your shell so it finds the command and passes it a variable. Read more in the [Bash Reference Manual](https://www.gnu.org/software/bash/manual/html_node/index.html).

Every new login or interactive bash shell runs `~/.bashrc`. The setup added a few lines to it that also load every file ending in `.sh` in `~/.bashrc.d`.

## Requirements

- Write the script `~/exercise/scripts/bin/{{script}}`. It starts with a shebang line and is executable.
- The script prints `$GREETING, <name>!`. The greeting comes from the environment variable `GREETING` and the name from the first argument. With `GREETING=Hi`, `{{script}} Anna` prints `Hi, Anna!`.
- Create `~/.bashrc.d/scripts.sh`. It puts `~/exercise/scripts/bin` on the `PATH`, so every new shell runs `{{script}}` from any directory.
- In the same file, export `GREETING` with the value `{{greeting}}`.

Your open shell does not read the file again. Load it with `source ~/.bashrc.d/scripts.sh`, or start a new shell with `bash -l` and leave it with `exit`.

## Also try

- Print the directories on your `PATH` one per line: `echo "$PATH" | tr ':' '\n'`.
- Run `GREETING=Servus {{script}} Anna`. A variable set in front of a command only applies to that command.
- Set a variable without `export`, for example `COLOR=blue`, and run `bash -c 'echo "$COLOR"'`. The child shell prints an empty line.
