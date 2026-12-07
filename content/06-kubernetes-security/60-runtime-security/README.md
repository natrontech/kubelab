An attacker in a cluster leaves traces: requests in the API server's audit log, system calls on the node, CPU that nobody planned for. In this module you turn on audit logging and read an audit log to follow an attack. You catch a misbehaving pod with Falco and trace a busy process on the node back to its pod. Then you make containers immutable, so whoever gets into one cannot change it.

## You will learn how to
- Turn on audit logging with a policy that logs each kind of request at the right level
- Find a misbehaving pod with Falco and keep its alert as evidence
- Map a busy process on the node to its container and pod
- Follow an attack through an audit log with jq and revoke the attacker's access
- Make a container immutable with a read-only root filesystem
