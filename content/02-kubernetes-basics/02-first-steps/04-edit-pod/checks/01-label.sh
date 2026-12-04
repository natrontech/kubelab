# Pod wordpress has the label security=404
kubectl -n shop get pod wordpress >/dev/null 2>&1 || { echo "The pod wordpress is missing from the namespace shop. Reset the exercise."; exit 1; }
value=$(kubectl -n shop get pod wordpress -o jsonpath='{.metadata.labels.security}')
[ -n "$value" ] || { echo "wordpress has no label security yet."; exit 1; }
[ "$value" = 404 ] || { echo "The label security is '$value', not 404."; exit 1; }
echo "wordpress has the label security=404."
