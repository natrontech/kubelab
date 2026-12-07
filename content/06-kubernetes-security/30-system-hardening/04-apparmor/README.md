The pod `{{app}}` in the namespace `apparmor-{{app}}` only reads files. Confine it with the AppArmor profile `k8s-{{app}}-readonly`, so that even an attacker who gets into the container cannot write a single file.

The profile is in `/etc/apparmor.d/k8s-{{app}}-readonly` and denies every file write. Nobody has loaded it into the kernel yet.

- The profile `k8s-{{app}}-readonly` is loaded in enforce mode.
- The pod `{{app}}` asks for the profile with the `appArmorProfile` field of its security context, not with the old annotation.
- Writing a file in the pod fails, and the pod keeps running.

[AppArmor](https://kubernetes.io/docs/tutorials/security/apparmor/) limits a program to what its profile allows. The kubelet does not load profiles. A profile must be loaded on the node before a pod that asks for it starts there, or the container fails to start. On a cluster with several nodes, like the one in the exam, connect to the node with `ssh` first and load the profile there.
