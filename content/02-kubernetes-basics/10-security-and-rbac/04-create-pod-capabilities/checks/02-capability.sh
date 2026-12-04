# The container has the capability SYS_TIME
caps=$(kubectl get pod clock -n time -o jsonpath='{.spec.containers[0].securityContext.capabilities.add}' 2>/dev/null)
if [[ "$caps" != *SYS_TIME* ]]; then
  echo "The container does not add the capability SYS_TIME."
  exit 1
fi
# CAP_SYS_TIME is bit 25 of the effective capability set of the main process.
capeff=$(kubectl exec clock -n time -- awk '/^CapEff/ {print $2}' /proc/1/status 2>/dev/null)
if [ -z "$capeff" ] || (( ((16#$capeff) >> 25 & 1) == 0 )); then
  echo "The main process of the container does not hold CAP_SYS_TIME."
  exit 1
fi
echo "The container has the capability SYS_TIME."
