#!/bin/bash
kubectl get namespace counting-service >/dev/null 2>&1 || kubectl create namespace counting-service
kubectl delete pod counter -n counting-service --ignore-not-found --now

kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: counter
  namespace: counting-service
spec:
  terminationGracePeriodSeconds: 1
  containers:
  - name: count
    image: busybox:1.37
    args:
    - /bin/sh
    - -c
    - >
      i=0;
      while true;
      do
        echo "$i: $(date)" >> /var/log/1.log;
        echo "$(date) INFO $i" >> /var/log/2.log;
        i=$((i+1));
        sleep 1;
      done
    volumeMounts:
    - name: varlog
      mountPath: /var/log
  - name: count-log-1
    image: busybox:1.37
    args: [/bin/sh, -c, 'tail -n+1 -F /var/log/1.log']
    volumeMounts:
    - name: varlog
      mountPath: /var/log
  volumes:
  - name: varlog
    emptyDir: {}
EOF
exit 0
