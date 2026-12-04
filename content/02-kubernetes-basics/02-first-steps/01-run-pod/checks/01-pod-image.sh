# Pod simple-pod uses the image nginx:1.29-alpine
img=$(kubectl -n app1 get pod simple-pod -o jsonpath='{.spec.containers[*].image}' 2>/dev/null)
[ -n "$img" ] || { echo "There is no pod simple-pod in the namespace app1 yet."; exit 1; }
img=${img#docker.io/}; img=${img#library/}
[ "$img" = nginx:1.29-alpine ] || { echo "simple-pod runs '$img', not nginx:1.29-alpine."; exit 1; }
echo "simple-pod uses nginx:1.29-alpine."
