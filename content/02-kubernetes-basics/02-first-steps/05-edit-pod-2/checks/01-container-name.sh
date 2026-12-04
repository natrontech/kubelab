# The container is named frontend-p1
names=$(kubectl -n social get pod frontend -o jsonpath='{.spec.containers[*].name}' 2>/dev/null)
[ -n "$names" ] || { echo "There is no pod frontend in the namespace social."; exit 1; }
[ "$names" = frontend-p1 ] || { echo "The pod frontend has the container(s) '$names'. Expected exactly one container named frontend-p1."; exit 1; }
echo "The container is named frontend-p1."
