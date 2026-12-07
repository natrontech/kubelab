Start Falco, wait for an alert from `runtime-{{team}}` and save it:

```bash
systemctl start falco
journalctl -u falco -f | grep k8s_ns_name=runtime-{{team}}
journalctl -u falco | grep -m1 k8s_ns_name=runtime-{{team}} > /root/falco-alert.txt
```

The alert comes from the rule `Read sensitive file untrusted`:

```text
Warning Sensitive file opened for reading by non-trusted program | file=/etc/shadow ... process=md5sum ... container_name=worker ... k8s_pod_name={{bad}}-7c9d8b6f5-x2kqp k8s_ns_name=runtime-{{team}}
```

The pod name starts with the name of its Deployment. Stop that Deployment, then Falco:

```bash
kubectl -n runtime-{{team}} scale deployment {{bad}} --replicas=0
systemctl stop falco
```

All three Deployments run the same image and the same script from the ConfigMap `worker-script`. Their pod specs differ only in the ConfigMap they load their environment from. In `{{bad}}-env`, `WARMUP` is `full`, and the script then runs `md5sum /etc/*` every few seconds. The glob includes `/etc/shadow`, the file with the password hashes. Nothing in the pod spec points at it, which is why runtime detection matters: Falco sees what a process does, not what its manifest says.

Falco's modern eBPF probe sees every `openat` on the node. The rule matches when a process opens a file from the list `sensitive_file_names` for reading, unless the process is on a trusted list (`sshd`, `sudo`, the shells and more). `md5sum` is not. The container plugin asks containerd which container the process belongs to and adds the container and Kubernetes fields to the alert.

Scaling to 0 stops the reads at once and keeps the Deployment, its ConfigMaps and its ReplicaSet for the investigation. Deleting the Deployment would also stop it, but would throw that evidence away.
