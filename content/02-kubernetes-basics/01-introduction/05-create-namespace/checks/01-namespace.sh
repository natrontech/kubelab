# The namespace introduction exists
phase=$(kubectl get namespace introduction -o jsonpath='{.status.phase}' 2>/dev/null)
[ -n "$phase" ] || { echo "The namespace introduction does not exist yet."; exit 1; }
[ "$phase" = Active ] || { echo "The namespace introduction is $phase, not Active."; exit 1; }
echo "The namespace introduction exists."
