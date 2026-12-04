# Web Pods reach the database on TCP port 3306
if ! kubectl get networkpolicy db-access -n database >/dev/null 2>&1; then
  echo "NetworkPolicy db-access does not exist in namespace database."
  exit 1
fi
ip=$(kubectl get pod db -n database -o jsonpath='{.status.podIP}' 2>/dev/null)
if [ -z "$ip" ]; then
  echo "The test Pod db is not running. Run the setup again."
  exit 1
fi
if ! kubectl exec web -n database -- nc -z -w 2 "$ip" 3306 2>/dev/null; then
  echo "Pod web cannot connect to db on port 3306."
  exit 1
fi
echo "Pod web connects to db on port 3306."
