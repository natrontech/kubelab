# The Deployment has the init container wait-for-db
spec=$(kubectl get deployment myapp -n myapp -o json 2>/dev/null)
if [ -z "$spec" ]; then
  echo "Deployment myapp does not exist in namespace myapp."
  exit 1
fi
init=$(echo "$spec" | jq -c '.spec.template.spec.initContainers // [] | map(select(.name == "wait-for-db")) | .[0] // empty')
if [ -z "$init" ]; then
  echo "The Deployment has no init container named wait-for-db."
  exit 1
fi
if [ "$(echo "$init" | jq -r .image)" != "postgres:17-alpine" ]; then
  echo "The init container wait-for-db does not use postgres:17-alpine."
  exit 1
fi
if ! echo "$init" | jq -r '(.command // []) + (.args // []) | join(" ")' | grep -q pg_isready; then
  echo "The init container wait-for-db does not run pg_isready."
  exit 1
fi
if ! echo "$spec" | jq -e '.spec.template.spec.containers[] | select(.name == "myapp" and .image == "nginx:1.29-alpine")' >/dev/null; then
  echo "The nginx container myapp is missing or changed."
  exit 1
fi
echo "The Deployment has the init container wait-for-db."
