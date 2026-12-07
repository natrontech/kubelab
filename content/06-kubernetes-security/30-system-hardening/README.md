A cluster is only as safe as the nodes it runs on. An attacker who breaks out of a container lands on the node, so every service, account and open port there is one more way in. This module hardens the node `kubelab` itself. Then it uses AppArmor and seccomp, two security features of the Linux kernel, to limit what a container may do even after someone takes it over.

## You will learn how to
- Find a network service the node does not need and remove it for good
- Take sudo rights from a user and lock a service account
- Close a port on the node with an nftables rule without breaking the cluster
- Load an AppArmor profile and run a pod under it
- Install a seccomp profile and run containers with Localhost and RuntimeDefault profiles
