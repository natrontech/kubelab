# The upgrade kept the values from the install
revision=$(helm ls -n blog -o json 2>/dev/null | jq -r '.[] | select(.name == "my-blog") | .revision')
if [ "${revision:-0}" -lt 2 ]; then
  echo "The release my-blog has not been upgraded yet."
  exit 1
fi
env=$(kubectl get deployment my-blog-podinfo -n blog -o json 2>/dev/null | jq -c '[.spec.template.spec.containers[0].env[]? | {(.name): .value}] | add // {}')
if [ "$(echo "$env" | jq -r '.PODINFO_UI_MESSAGE // ""')" != "Welcome to my blog" ] || [ "$(echo "$env" | jq -r '.PODINFO_UI_COLOR // ""')" != "#2f855a" ]; then
  echo "The values ui.message and ui.color from the install are lost."
  exit 1
fi
echo "The upgrade kept the values from the install."
