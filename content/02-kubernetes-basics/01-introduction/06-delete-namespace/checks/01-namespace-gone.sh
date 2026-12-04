# The namespace hello is deleted
out=$(kubectl get namespace hello -o jsonpath='{.status.phase}' 2>&1)
case "$out" in
  *NotFound*|*"not found"*) echo "The namespace hello is gone."; exit 0 ;;
  Terminating) echo "The namespace hello is being deleted."; exit 0 ;;
  Active) echo "The namespace hello still exists."; exit 1 ;;
esac
echo "Could not read the namespace: $out"
exit 1
