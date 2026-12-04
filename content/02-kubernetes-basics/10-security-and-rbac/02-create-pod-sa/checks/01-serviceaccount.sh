# ServiceAccount bird exists
if ! kubectl get serviceaccount bird -n sky >/dev/null 2>&1; then
  echo "ServiceAccount bird does not exist in namespace sky."
  exit 1
fi
echo "ServiceAccount bird exists."
