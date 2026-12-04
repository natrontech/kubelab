# All other traffic to the database is blocked
if ! kubectl get networkpolicy db-access -n database >/dev/null 2>&1; then
  echo "NetworkPolicy db-access does not exist in namespace database."
  exit 1
fi
ip=$(kubectl get pod db -n database -o jsonpath='{.status.podIP}' 2>/dev/null)
# The client Pods must work, otherwise a failed connection proves nothing.
if [ -z "$ip" ] || ! kubectl exec other -n database -- true 2>/dev/null || ! kubectl exec web -n database -- true 2>/dev/null; then
  echo "The test Pods db, web and other are not all running. Run the setup again."
  exit 1
fi
if kubectl exec other -n database -- nc -z -w 1 "$ip" 3306 2>/dev/null; then
  echo "Pod other can still connect to db on port 3306."
  exit 1
fi
if kubectl exec web -n database -- nc -z -w 1 "$ip" 8080 2>/dev/null; then
  echo "Pod web can still connect to db on port 8080."
  exit 1
fi
echo "Other Pods and other ports are blocked."
