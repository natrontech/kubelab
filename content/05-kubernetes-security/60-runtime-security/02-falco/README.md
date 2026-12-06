One of the three Deployments in `runtime-{{team}}` does something a shop service never should. Use [Falco](https://falco.org/docs/) to find out which one, stop it and keep the evidence.

Falco watches the system calls of every process on the node and checks them against rules. Its default rules in `/etc/falco/falco_rules.yaml` cover typical attacker behavior, such as reading password files or starting a shell in a container. For each alert, Falco adds the container, the pod and the namespace it came from.

- Scale the Deployment that Falco reports to 0 replicas. Keep the Deployment itself: the team wants to look at it later.
- Leave the other two Deployments running.
- Save one Falco alert about the pod to `/root/falco-alert.txt`.

Falco is installed on the node and does not start on its own. On this lab it is the systemd service `falco`: `systemctl start falco` starts it within about ten seconds, and `journalctl -u falco -f` follows its alerts. You can also run `falco` in the foreground and stop it with Ctrl-C. Falco uses CPU, so stop it when you are done.

In the exam, Falco may already run, or write its alerts to a file. `file_output` in `/etc/falco/falco.yaml` sets that file.
