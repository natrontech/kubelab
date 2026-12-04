# Pod hungry-server runs nginx:1.29-alpine
img=$(kubectl -n app3 get pod hungry-server -o jsonpath='{.spec.containers[0].image}' 2>/dev/null)
[ -n "$img" ] || { echo "There is no pod hungry-server in the namespace app3 yet."; exit 1; }
img=${img#docker.io/}; img=${img#library/}
[ "$img" = nginx:1.29-alpine ] || { echo "hungry-server runs '$img', not nginx:1.29-alpine."; exit 1; }
phase=$(kubectl -n app3 get pod hungry-server -o jsonpath='{.status.phase}')
[ "$phase" = Running ] || { echo "hungry-server is $phase, not Running."; exit 1; }
echo "hungry-server runs nginx:1.29-alpine."
