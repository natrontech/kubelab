# ServiceAccount helpdesk exists
if ! kubectl get serviceaccount helpdesk -n management >/dev/null 2>&1; then
  echo "ServiceAccount helpdesk does not exist in namespace management."
  exit 1
fi
echo "ServiceAccount helpdesk exists."
