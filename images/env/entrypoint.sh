#!/bin/sh
# Container entrypoint (docker driver). The VM uses systemd units instead.
# cgroup v2: move our processes out of the root cgroup so the kubelet can
# create its own hierarchy (same trick as k3d).
if [ -f /sys/fs/cgroup/cgroup.controllers ]; then
  mkdir -p /sys/fs/cgroup/init
  xargs -rn1 < /sys/fs/cgroup/cgroup.procs > /sys/fs/cgroup/init/cgroup.procs 2>/dev/null || :
  sed -e 's/ / +/g' -e 's/^/+/' < /sys/fs/cgroup/cgroup.controllers > /sys/fs/cgroup/cgroup.subtree_control 2>/dev/null || :
fi
kubelab-k3s start
exec lab agent
