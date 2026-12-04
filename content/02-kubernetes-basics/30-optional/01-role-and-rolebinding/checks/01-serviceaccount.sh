# ServiceAccount pod-reader exists
if ! kubectl get serviceaccount pod-reader -n team-a >/dev/null 2>&1; then
  echo "ServiceAccount pod-reader does not exist in namespace team-a."
  exit 1
fi
echo "ServiceAccount pod-reader exists."
