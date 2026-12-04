# The CPU limit is 500m
kubectl -n app3 get pod hungry-server >/dev/null 2>&1 || { echo "There is no pod hungry-server in the namespace app3 yet."; exit 1; }
cpu=$(kubectl -n app3 get pod hungry-server -o jsonpath='{.spec.containers[0].resources.limits.cpu}')
case "$cpu" in
  500m|0.5) echo "The CPU limit is 500m." ;;
  "") echo "The container has no CPU limit."; exit 1 ;;
  *) echo "The CPU limit is $cpu, not 500m."; exit 1 ;;
esac
