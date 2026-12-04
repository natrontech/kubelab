# NetworkPolicy db-access selects the database Pods
np=$(kubectl get networkpolicy db-access -n database -o json 2>/dev/null)
if [ -z "$np" ]; then
  echo "NetworkPolicy db-access does not exist in namespace database."
  exit 1
fi
if ! kubectl get pod db -n database >/dev/null 2>&1; then
  echo "The test Pod db is missing. Run the setup again."
  exit 1
fi
# Turn the podSelector into a label selector and see which test Pods it matches.
selector=$(echo "$np" | jq -r '.spec.podSelector as $s
  | [($s.matchLabels // {}) | to_entries[] | "\(.key)=\(.value)"]
  + [($s.matchExpressions // [])[]
     | if .operator == "In" then "\(.key) in (\(.values | join(",")))"
       elif .operator == "NotIn" then "\(.key) notin (\(.values | join(",")))"
       elif .operator == "Exists" then .key
       else "!\(.key)" end]
  | join(",")')
matched=$(kubectl get pods -n database -l "$selector" -o jsonpath='{.items[*].metadata.name}' 2>/dev/null)
if [ "$matched" != "db" ]; then
  echo "The policy selects '${matched:-no Pods}', expected only the database Pod db."
  exit 1
fi
echo "NetworkPolicy db-access selects the database Pods."
