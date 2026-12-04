# Pod simple-pod uses the image redis:8.2-alpine
img=$(kubectl -n app2 get pod simple-pod -o jsonpath='{.spec.containers[*].image}' 2>/dev/null)
[ -n "$img" ] || { echo "There is no pod simple-pod in the namespace app2 yet."; exit 1; }
img=${img#docker.io/}; img=${img#library/}
[ "$img" = redis:8.2-alpine ] || { echo "simple-pod runs '$img', not redis:8.2-alpine."; exit 1; }
echo "simple-pod uses redis:8.2-alpine."
