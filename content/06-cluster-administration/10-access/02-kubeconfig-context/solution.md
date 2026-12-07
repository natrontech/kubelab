```bash
cd ~/exercise/kubeconfig
K="--kubeconfig {{user}}.kubeconfig"
kubectl config set-cluster kubelab $K --server=https://127.0.0.1:6443 --certificate-authority=ca.crt --embed-certs
kubectl config set-credentials {{user}} $K --client-certificate={{user}}.crt --client-key={{user}}.key --embed-certs
kubectl config set-context {{context}} $K --cluster=kubelab --user={{user}} --namespace={{ns}}
kubectl config use-context {{context}} $K
```

Each `kubectl config` call edits one entry and creates the file if it is missing. Without `--kubeconfig`, it would change the file in `$KUBECONFIG`, here the admin kubeconfig of the lab.

`--embed-certs` copies the certificate, the key and the CA into the file as base64 data. The kubeconfig then works on its own, also on another machine. Without it, the file only holds paths, and it breaks when the files move.

The context names the cluster and the user entries by name, so `kubelab` and `{{user}}` are labels you choose. The namespace in the context is the default for every command that has no `-n`. Try it:

```bash
export KUBECONFIG=~/exercise/kubeconfig/{{user}}.kubeconfig
kubectl auth whoami
kubectl get pods
kubectl get pods -n kube-system
```

The last command fails: `{{user}}` may only work in `{{ns}}`. Switch back to the admin with `unset KUBECONFIG`, or start a new shell.

In the exam you switch contexts often. `kubectl config get-contexts` lists them, and `kubectl config use-context <name>` switches. Run the command the task gives you at its start.
