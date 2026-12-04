# The file /secret/username holds the decoded username
value=$(kubectl exec simple-pod -n purple -- cat /secret/username 2>/dev/null)
if [ "$value" != "alpha-beta" ]; then
  echo "/secret/username in simple-pod does not hold the username. Is the Pod running?"
  exit 1
fi
echo "/secret/username holds the decoded username."
