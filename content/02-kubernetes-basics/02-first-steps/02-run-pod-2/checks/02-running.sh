# Pod simple-pod is running
phase=$(kubectl -n app2 get pod simple-pod -o jsonpath='{.status.phase}' 2>/dev/null)
[ -n "$phase" ] || { echo "There is no pod simple-pod in the namespace app2 yet."; exit 1; }
[ "$phase" = Running ] || { echo "simple-pod is $phase. Check 'kubectl describe pod simple-pod -n app2' for events."; exit 1; }
echo "simple-pod is running."
