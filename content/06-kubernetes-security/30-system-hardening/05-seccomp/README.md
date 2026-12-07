Start the pod `{{app}}` from `/root/seccomp/{{app}}.yaml` in the namespace `seccomp-{{app}}`, but first limit the system calls its containers may make with seccomp.

- The profile `/root/seccomp/{{profile}}.json` blocks the system calls behind `chmod`. Install it as `/var/lib/kubelet/seccomp/profiles/{{profile}}.json`.
- The container `app` runs with that profile.
- Every other container runs with the container runtime's default profile, `RuntimeDefault`.
- In `app`, `chmod` fails and everything else still works.

[Seccomp](https://kubernetes.io/docs/tutorials/security/seccomp/) filters the system calls a process may make. Without a `seccompProfile`, Kubernetes starts a container with no filter at all. The kubelet reads `Localhost` profiles from its directory `/var/lib/kubelet/seccomp/`, on k3s as on kubeadm. A profile must be there, on every node where the pod may run, before the pod starts.
