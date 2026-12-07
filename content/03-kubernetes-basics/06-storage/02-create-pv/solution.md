```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: {{pv}}
spec:
  capacity:
    storage: {{size}}Gi
  accessModes: [ReadWriteOnce]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: ""
  hostPath:
    path: /srv/{{pv}}
    type: DirectoryOrCreate
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: {{pvc}}
  namespace: {{ns}}
spec:
  storageClassName: ""
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: {{size}}Gi
```

```bash
kubectl apply -f pv.yaml
kubectl get pv {{pv}}          # STATUS Bound, CLAIM {{ns}}/{{pvc}}
kubectl get pvc -n {{ns}}
```

Kubernetes binds a claim to a PV with the same StorageClass, at least the requested size and the requested access mode. The empty `storageClassName: ""` matters on the claim. Without it, the admission plugin `DefaultStorageClass` fills in the default class, `local-path` on k3s. The claim then waits for a pod and gets a new volume from the provisioner, and your PV stays `Available`. To bind to one PV by name, set `volumeName: {{pv}}` in the claim as well.

`Retain` keeps the PV and its data when the claim is deleted. The PV turns `Released` and binds to no new claim until an admin cleans it up and removes `spec.claimRef`. `hostPath` uses a directory on the node, so it suits a single-node lab or node-local data, not shared storage. `type: DirectoryOrCreate` creates the directory if it is missing.
