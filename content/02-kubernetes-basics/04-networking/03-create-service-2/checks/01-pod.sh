# A pod in dev3 runs nginx:1.29-alpine
n=$(kubectl get pods -n dev3 -o json 2>/dev/null | jq '[.items[]
  | select(any(.spec.containers[]; .image == "nginx:1.29-alpine" or .image == "docker.io/library/nginx:1.29-alpine"))
  | select(any(.status.conditions[]?; .type == "Ready" and .status == "True"))] | length')
if [ "${n:-0}" -gt 0 ]; then
  echo "A pod with nginx:1.29-alpine is ready."
  exit 0
fi
echo "No ready pod in dev3 runs the image nginx:1.29-alpine."
exit 1
