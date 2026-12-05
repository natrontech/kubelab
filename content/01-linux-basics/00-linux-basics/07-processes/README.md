Find running processes, send them signals and start a program in the background. The setup started two programs from `~/exercise/processes/bin`: `{{app}}` and `{{stuck}}`. Read more about signals in [signal(7)](https://man7.org/linux/man-pages/man7/signal.7.html).

## Requirements

- Write the PID of `{{app}}` to `~/exercise/processes/app.pid`. The file holds only the number. Keep `{{app}}` running.
- `{{stuck}}` hangs and ignores a plain `kill`. Stop it anyway.
- Start `~/exercise/processes/ticker.sh` in the background. Its output goes to `~/exercise/processes/ticker.log`. Keep it running.

## Also try

- Show the processes as a tree with `ps -ef --forest` or `pstree -p`. Which process is the parent of each `sleep 60`?
- List your background jobs with `jobs`. `fg` brings a job to the foreground. Ctrl+Z pauses it, and `bg` lets it run on in the background.
- Follow the log with `tail -f ~/exercise/processes/ticker.log`. Ctrl+C ends `tail`, not `ticker.sh`.
