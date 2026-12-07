Start with what the pod waits for:

```bash
kubectl describe pod {{app}} -n {{ns}} | tail -5
kubectl describe pvc {{claim}} -n {{ns}} | tail -5
```

The scheduler cannot place the pod while its claim is unbound, and the claim names the StorageClass `{{sc}}`, which does not exist. Find the driver that can provision the volume:

```bash
kubectl get csidrivers
kubectl get csinode kubelab -o jsonpath='{.spec.drivers[*].name}'
```

`CSIDriver` objects are cluster-wide: the driver created one when it was installed. The `CSINode` of a node lists the drivers whose node part registered with that node's kubelet. A driver in `csidrivers` but missing in a `CSINode` cannot mount volumes on that node.

Create the class with the driver as provisioner:

```bash
kubectl apply -f - <<'YAML'
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: {{sc}}
provisioner: hostpath.csi.k8s.io
volumeBindingMode: WaitForFirstConsumer
YAML
kubectl get pvc,pod -n {{ns}} -w
```

Within seconds the claim is `Bound` and the pod runs. The chain behind it:

1. The scheduler picks a node for the pod and writes it into the claim (`volume.kubernetes.io/selected-node`). `WaitForFirstConsumer` makes the claim wait for this step, so a node-local volume ends up on the node where the pod runs.
2. The `csi-provisioner` sidecar watches claims of classes with its driver's name. It calls the driver's `CreateVolume` and creates a PersistentVolume with a `csi` source.
3. The kubelet on the node calls the node part of the driver to mount the volume into the pod.

Look at the volume:

```bash
pv=$(kubectl get pvc {{claim}} -n {{ns}} -o jsonpath='{.spec.volumeName}')
kubectl get pv "$pv" -o jsonpath='{.spec.csi}{"\n"}'
kubectl -n csi-hostpath get pods
```

`spec.csi.driver` names the driver and `volumeHandle` is the driver's own id for the volume. The driver pod runs three containers: the driver itself and two sidecars from the Kubernetes storage group, `csi-provisioner` for the API side and `node-driver-registrar` for the kubelet. Real drivers add more sidecars for attach, resize and snapshots.

The class has the default `reclaimPolicy: Delete`. When the claim goes, the provisioner calls `DeleteVolume` and the data is gone. Set `Retain` for data that must outlive its claim.
