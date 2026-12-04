# Pod logger has the hostPath volume logger-volume
pod=$(kubectl get pod logger -n logs -o json 2>/dev/null) || { echo "The pod logger is missing from the namespace logs."; exit 1; }
path=$(jq -r '.spec.volumes[]? | select(.name == "logger-volume") | .hostPath.path // "not a hostPath"' <<<"$pod")
if [ -z "$path" ]; then
  echo "The pod logger has no volume named logger-volume."
  exit 1
fi
if [ "$path" != /var/log/syslog ]; then
  echo "The volume logger-volume points to $path, expected the hostPath /var/log/syslog."
  exit 1
fi
echo "The volume logger-volume is the hostPath /var/log/syslog."
