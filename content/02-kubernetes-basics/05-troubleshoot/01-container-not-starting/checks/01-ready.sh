# All containers of pod myapplication are ready
pod=$(kubectl get pod myapplication -n prod -o json 2>/dev/null) || { echo "The pod myapplication is missing from the namespace prod."; exit 1; }
for c in data web; do
  if ! jq -e --arg c "$c" 'any(.spec.containers[]; .name == $c)' <<<"$pod" >/dev/null; then
    echo "The container $c is missing. Keep both containers."
    exit 1
  fi
done
web=$(jq -r '.spec.containers[] | select(.name == "web") | .image' <<<"$pod")
case "$web" in
  nginx | nginx:* | nginx@* | docker.io/library/nginx*) ;;
  *) echo "The container web runs $web, expected an nginx image."; exit 1 ;;
esac
notready=$(jq -r '[.status.containerStatuses[]? | select(.ready | not) | .name] | join(", ")' <<<"$pod")
total=$(jq '[.status.containerStatuses[]?] | length' <<<"$pod")
if [ "$total" != 2 ] || [ -n "$notready" ]; then
  echo "Not ready yet: ${notready:-all containers}."
  exit 1
fi
echo "Both containers of myapplication are ready."
