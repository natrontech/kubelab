# The Pods are scheduled and ready
ready=$(kubectl get deployment webservice -n team-b -o jsonpath='{.status.readyReplicas}' 2>/dev/null)
if [ "${ready:-0}" -lt 1 ]; then
  echo "Deployment webservice has no ready Pod yet."
  exit 1
fi
echo "Deployment webservice has $ready ready Pod(s)."
