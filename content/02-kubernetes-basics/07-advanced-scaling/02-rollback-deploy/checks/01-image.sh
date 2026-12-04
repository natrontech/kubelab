# The Deployment uses the previous image again
image=$(kubectl get deployment myapp -n api -o jsonpath='{.spec.template.spec.containers[?(@.name=="myapp")].image}' 2>/dev/null)
if [ "$image" != "nginx:1.29-alpine" ]; then
  echo "The Deployment uses image '${image:-none}'. That is not the image of the previous revision."
  exit 1
fi
echo "The Deployment uses nginx:1.29-alpine again."
