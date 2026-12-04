# The Pod runs as UID 101 through its security context
IFS='|' read -r pod_uid c_uid < <(kubectl get pod lion -n zoo -o jsonpath='{.spec.securityContext.runAsUser}|{.spec.containers[0].securityContext.runAsUser}' 2>/dev/null)
uid=${c_uid:-$pod_uid}
if [ "$uid" != "101" ]; then
  echo "The security context sets runAsUser to '${uid:-nothing}', expected the UID of the nginx user."
  exit 1
fi
actual=$(kubectl exec lion -n zoo -- id -u 2>/dev/null)
if [ "$actual" != "101" ]; then
  echo "The container process does not run as UID 101."
  exit 1
fi
echo "The Pod runs as UID 101."
