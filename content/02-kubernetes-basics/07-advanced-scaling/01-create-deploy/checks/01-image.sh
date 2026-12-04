# Deployment appdata runs httpd:2.4-alpine
image=$(kubectl get deployment appdata -n world -o jsonpath='{.spec.template.spec.containers[*].image}' 2>/dev/null)
if [ -z "$image" ]; then
  echo "Deployment appdata does not exist in namespace world."
  exit 1
fi
if ! [[ "$image" =~ ^(docker\.io/)?(library/)?httpd:2\.4-alpine$ ]]; then
  echo "The Deployment uses image '$image', expected httpd:2.4-alpine."
  exit 1
fi
echo "Deployment appdata runs httpd:2.4-alpine."
