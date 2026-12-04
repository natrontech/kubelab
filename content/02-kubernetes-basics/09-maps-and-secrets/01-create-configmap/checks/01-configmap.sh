# ConfigMap webserver-data holds background=red and title=hello
data=$(kubectl get configmap webserver-data -n blue -o json 2>/dev/null | jq -c '.data // {}')
if [ -z "$data" ]; then
  echo "ConfigMap webserver-data does not exist in namespace blue."
  exit 1
fi
if [ "$(echo "$data" | jq -r .background)" != "red" ]; then
  echo "The key background is missing or not red."
  exit 1
fi
if [ "$(echo "$data" | jq -r .title)" != "hello" ]; then
  echo "The key title is missing or not hello."
  exit 1
fi
echo "ConfigMap webserver-data holds both keys."
