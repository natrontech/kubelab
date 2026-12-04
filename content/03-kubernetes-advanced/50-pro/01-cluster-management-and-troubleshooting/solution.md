```bash
ns=advanced-lab
kubectl -n $ns set image deployment/advanced-deployment nginx=nginx:1.29-alpine
kubectl -n $ns scale deployment/advanced-deployment --replicas=3
kubectl -n $ns patch service advanced-svc --type=json -p='[{"op":"replace","path":"/spec/ports/0/port","value":8080}]'
kubectl -n $ns patch configmap advanced-config --type=merge -p '{"data":{"advanced-config-key":"advanced-value"}}'
kubectl -n $ns patch secret app-secret --type=merge -p '{"stringData":{"password":"S3cure-Passw0rd"}}'
kubectl patch pv misconfigured-pv -p '{"spec":{"capacity":{"storage":"2Gi"}}}'
kubectl -n $ns delete pvc misconfigured-pvc
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: misconfigured-pvc
  namespace: advanced-lab
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: nfs-data
  resources:
    requests:
      storage: 2Gi
EOF
```

The Deployment pulled a misspelled tag (`1.29-alpnie`), so its pod was stuck in `ImagePullBackOff`. The PVC asked for 2Gi in the class `manual`, but the only PV offered 1Gi in the class `nfs-data`. The PV controller binds a claim only to a volume with the same class and enough capacity. Because a PVC's storage class is immutable, the claim has to be recreated.
