# The file /data/background contains red
value=$(kubectl exec simple-pod -n pink -- cat /data/background 2>/dev/null)
if [ "$value" != "red" ]; then
  echo "/data/background in simple-pod does not contain red. Is the Pod running?"
  exit 1
fi
echo "/data/background contains red."
