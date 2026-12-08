Every object in the cluster lives in one datastore behind the API server. On a kubeadm cluster that is etcd. On this single-node k3s cluster it is a SQLite database that k3s serves through an etcd-compatible layer called kine. Lose it and the cluster forgets everything it runs.

## You will learn how to
- Find the cluster's datastore on the node
- Take a consistent backup of it while the cluster runs
- Check that the backup holds the objects you care about
- Back up etcd with etcdctl and restore it into a new data directory
