# The memory limit is 500Mi
kubectl -n app3 get pod hungry-server >/dev/null 2>&1 || { echo "There is no pod hungry-server in the namespace app3 yet."; exit 1; }
mem=$(kubectl -n app3 get pod hungry-server -o jsonpath='{.spec.containers[0].resources.limits.memory}')
case "$mem" in
  500Mi|524288000) echo "The memory limit is 500Mi." ;;
  "") echo "The container has no memory limit."; exit 1 ;;
  *) echo "The memory limit is $mem, not 500Mi."; exit 1 ;;
esac
