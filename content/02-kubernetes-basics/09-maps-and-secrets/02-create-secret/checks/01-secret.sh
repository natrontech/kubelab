# Secret db-config holds USERNAME and PASSWORD
data=$(kubectl get secret db-config -n orange -o json 2>/dev/null | jq -c '.data // {}')
if [ -z "$data" ]; then
  echo "Secret db-config does not exist in namespace orange."
  exit 1
fi
if [ "$(echo "$data" | jq -r '.USERNAME // ""' | base64 -d 2>/dev/null)" != "admin" ]; then
  echo "The key USERNAME is missing or has the wrong value."
  exit 1
fi
if [ "$(echo "$data" | jq -r '.PASSWORD // ""' | base64 -d 2>/dev/null)" != "supersafe" ]; then
  echo "The key PASSWORD is missing or has the wrong value."
  exit 1
fi
echo "Secret db-config holds both keys."
