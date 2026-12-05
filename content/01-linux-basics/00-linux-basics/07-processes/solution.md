```bash
cd ~/exercise/processes
ps -ef | grep -E '{{app}}|{{stuck}}'
pgrep {{app}} > app.pid
kill $(pgrep {{stuck}})       # SIGTERM: {{stuck}} ignores it
pkill -KILL {{stuck}}         # SIGKILL: the kernel ends the process
./ticker.sh > ticker.log &
```

`pgrep` prints the PIDs of processes whose name matches, so its output can go straight into a file. `kill` sends SIGTERM by default. That signal asks a program to exit, and a program may catch or ignore it: `{{stuck}}` runs `trap '' TERM`. SIGKILL (`-9` or `-KILL`) never reaches the program. The kernel ends it, so the program gets no chance to clean up. Use it only when SIGTERM does not work. The `&` at the end starts `ticker.sh` as a background job, and `>` sends its output to `ticker.log` instead of your terminal.
