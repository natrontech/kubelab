# The release is deployed with image tag 6.17.0
status=$(helm ls -n blog -o json 2>/dev/null | jq -r '.[] | select(.name == "my-blog") | .status')
if [ "$status" != "deployed" ]; then
  echo "The release my-blog is '${status:-missing}', expected deployed."
  exit 1
fi
image=$(kubectl get deployment my-blog-podinfo -n blog -o jsonpath='{.spec.template.spec.containers[0].image}' 2>/dev/null)
if [[ "$image" != *:6.17.0 ]]; then
  echo "The Deployment runs '${image:-nothing}', expected the tag 6.17.0."
  exit 1
fi
echo "The release is deployed with image tag 6.17.0."
