# The release frontend is deployed
status=$(helm ls -n frontend -o json 2>/dev/null | jq -r '.[] | select(.name == "frontend") | .status')
if [ -z "$status" ]; then
  echo "The release frontend is missing. Run the setup again."
  exit 1
fi
if [ "$status" != "deployed" ]; then
  echo "The release frontend has the status $status."
  exit 1
fi
echo "The release frontend is deployed."
