# The terminal and the editor

The terminal is a root shell on your own Debian VM with k3s. Edit files in the editor next to it, or with vim or nano.

## What is installed

kubectl with completion and the alias `k`, Helm, Podman (also as `docker`), jq, yq, git, curl, tmux, vim and nano. The demo web app `kubelab-demo` is in the `PATH` for container exercises. `KUBECONFIG` is already set, so `kubectl get nodes` works right away. Exercises keep their files in `~/exercise`.

## Edit files

**Editor** in the bar above the terminal opens a file tree of your home directory and an editor. On a phone, open the **Files** tab. A file path in the task, like `~/exercise/pod.yaml`, opens that file. **Ctrl S** (**⌘ S** on a Mac) saves.

Or open files in the terminal:

- `nano deploy.yaml` is the easier one. **Ctrl O** saves, **Ctrl X** quits.
- `vim deploy.yaml` if you know vim. `:wq` saves and quits.

`kubectl edit` opens vi, which is vim here.

## Reload and lost connections

Your shell runs on the VM, not in the browser tab. When you reload the page or your network drops, the terminal reconnects to the same shell. Your variables, history and running programs are still there. While it reconnects, the terminal says so.

The shell ends when your lab stops. The next start opens a new shell.

## Keyboard

- **Tab** completes commands and file names inside the terminal.
- **Ctrl Shift M** lets Tab leave the terminal, so you can reach the rest of the page with the keyboard. Press it again to give Tab back to the terminal. On wide screens, the line under the terminal shows which mode is on.
- **Ctrl Enter** (**⌘ Enter** on a Mac) runs the checks, also while the terminal has focus.

## Reset an exercise

**Reset exercise** above the terminal runs the exercise setup again. Everything else in your cluster stays as it is.

## What is saved

When your lab stops, we save your cluster and your home directory (`/root`). The next start restores both. Changes outside them, such as installed packages, start fresh.

Opening an exercise removes the namespaces of other exercises, so old workloads do not slow your lab down. An exercise sets itself up again when you come back to it. While the exercise in your lab is not solved, the next one asks first: it sets up only when you choose **Set up this exercise**. Namespaces you create yourself stay.

## Start with a fresh cluster

If your cluster is broken beyond repair, stop the lab and choose **Start fresh**. It deletes the saved cluster and home directory and starts a new lab. Your progress and XP stay.
